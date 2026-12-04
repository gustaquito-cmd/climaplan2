package com.universidad.climaplan;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.universidad.climaplan.entity.EstadoUsuario;
import com.universidad.climaplan.entity.Rol;
import com.universidad.climaplan.entity.Usuario;
import com.universidad.climaplan.repository.UsuarioRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertTrue;

@Tag("api-matrix")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:api-matrix;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "app.auth.two-factor-enabled=false",
        "CORS_ALLOWED_ORIGINS=http://localhost:5173"
})
class ApiMatrixIntegrationTest {
    private static final String EMAIL = "matrix@example.test";
    private static final String PASSWORD = randomValue();
    private static final String PLAN = "{\"titulo\":\"Paseo\",\"ciudad\":\"Madrid\",\"fecha\":\"2030-12-01\",\"tipoActividad\":\"Caminata\",\"notas\":\"Prueba\"}";
    private final HttpClient client = HttpClient.newHttpClient();
    private final ObjectMapper json = new ObjectMapper();
    private final List<String> failures = new ArrayList<>();

    @LocalServerPort private int port;
    @Autowired private UsuarioRepository users;
    @Autowired private PasswordEncoder encoder;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        String secret = randomValue();
        registry.add("app.jwt.secret", () -> secret);
    }

    private static String randomValue() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return Base64.getEncoder().encodeToString(bytes);
    }

    @BeforeEach
    void seed() {
        Usuario user = new Usuario();
        user.setNombre("Usuario de prueba");
        user.setEmail(EMAIL);
        user.setPasswordHash(encoder.encode(PASSWORD));
        user.setRol(Rol.ROLE_USER);
        user.setEstado(EstadoUsuario.ACTIVO);
        user.setEmailVerified(true);
        users.saveAndFlush(user);
    }

    @Test
    void apiMatrix() throws Exception {
        String login = "{\"email\":\"" + EMAIL + "\",\"password\":\"" + PASSWORD + "\"}";
        HttpResponse<String> auth = send("CP-01", "POST", "/api/v1/auth/login", login, null, Map.of(), 200);
        JsonNode authJson = json.readTree(auth.body());
        String token = authJson.path("accessToken").asText();
        assertTrue(!token.isBlank(), "No se puede continuar sin un JWT de prueba");

        HttpResponse<String> created = send("CP-02", "POST", "/api/v1/plans", PLAN, token, Map.of(), 201);
        JsonNode createdJson = json.readTree(created.body());
        long id = createdJson.path("id").asLong();
        assertTrue(id > 0, "No se puede continuar sin un plan de prueba");
        check("CP-02", "titulo", "Paseo".equals(createdJson.path("titulo").asText()));
        String resource = "/api/v1/plans/" + id;
        HttpResponse<String> read = send("CP-03", "GET", resource, null, token, Map.of(), 200);
        check("CP-03", "lectura persistida", "Paseo".equals(json.readTree(read.body()).path("titulo").asText()));
        String update = PLAN.replace("Paseo", "Paseo actualizado");
        HttpResponse<String> updated = send("CP-04", "PUT", resource, update, token, Map.of(), 200);
        check("CP-04", "actualizacion", "Paseo actualizado".equals(json.readTree(updated.body()).path("titulo").asText()));
        send("CP-05", "DELETE", resource, null, token, Map.of(), 204);
        send("CP-06", "GET", resource, null, token, Map.of(), 404);
        send("CP-07", "POST", "/api/v1/plans", PLAN.replace("\"Paseo\"", "\"\""), token, Map.of(), 400);
        send("CP-08", "POST", "/api/v1/plans", PLAN.replace("2030-12-01", "2030-99-99"), token, Map.of(), 400);
        send("CP-09", "POST", "/api/v1/plans", "{\"titulo\":", token, Map.of(), 400);
        send("CP-10", "POST", "/api/v1/auth/login", "{\"email\":\"no-es-correo\",\"password\":\"" + PASSWORD + "\"}", null, Map.of(), 400);
        send("CP-11", "GET", "/api/v1/plans", null, null, Map.of(), 401);
        send("CP-12", "GET", "/api/v1/plans", null, randomValue(), Map.of(), 401);
        send("CP-13", "GET", "/api/v1/users/1", null, token, Map.of(), 403);
        send("CP-14", "POST", "/api/v1/auth/login", "{\"email\":\"' OR 1=1 --\",\"password\":\"" + PASSWORD + "\"}", null, Map.of(), 400);
        String xss = PLAN.replace("Paseo", "<script>alert(1)</script>");
        HttpResponse<String> xssResult = send("CP-15", "POST", "/api/v1/plans", xss, token, Map.of(), -1);
        check("CP-15", "la entrada debe rechazarse o sanitizarse",
                xssResult.statusCode() == 400 || xssResult.statusCode() == 422
                        || (xssResult.statusCode() == 201
                        && !json.readTree(xssResult.body()).path("titulo").asText().contains("<script>")));
        if (xssResult.statusCode() == 201) {
            long xssId = json.readTree(xssResult.body()).path("id").asLong();
            if (xssId > 0) {
                HttpRequest cleanup = HttpRequest.newBuilder(uri("/api/v1/plans/" + xssId))
                        .header("Authorization", "Bearer " + token).DELETE().build();
                client.send(cleanup, HttpResponse.BodyHandlers.discarding());
            }
        }
        HttpResponse<String> allowed = send("CP-16", "OPTIONS", "/api/v1/auth/login", null, null, Map.of(
                "Origin", "http://localhost:5173", "Access-Control-Request-Method", "POST"), 200);
        check("CP-16", "origen CORS permitido", allowed.headers().firstValue("Access-Control-Allow-Origin")
                .orElse("").equals("http://localhost:5173"));
        HttpResponse<String> rejected = send("CP-17", "OPTIONS", "/api/v1/auth/login", null, null, Map.of(
                "Origin", "https://untrusted.example.com", "Access-Control-Request-Method", "POST"), 403);
        check("CP-17", "origen CORS no permitido", rejected.headers().firstValue("Access-Control-Allow-Origin").isEmpty());
        send("CP-18", "GET", "/api/v1/plans", null, token, Map.of(), 200);
        send("CP-19", "POST", "/api/v1/auth/register",
                "{\"nombre\":\"Usuario Prueba\",\"email\":\"" + EMAIL + "\",\"password\":\"" + PASSWORD + "\"}",
                null, Map.of(), 409);
        send("CP-20", "GET", "/api/v1/plans/no-es-numero", null, token, Map.of(), 400);
        assertTrue(failures.isEmpty(), String.join("; ", failures));
    }

    private HttpResponse<String> send(String id, String method, String path, String body,
                                      String token, Map<String, String> headers, int expected) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(uri(path)).timeout(Duration.ofSeconds(10))
                .header("Accept", "application/json");
        if (token != null) request.header("Authorization", "Bearer " + token);
        if (body != null) request.header("Content-Type", "application/json");
        headers.forEach(request::header);
        request.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body));
        long start = System.nanoTime();
        HttpResponse<String> response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        long millis = Duration.ofNanos(System.nanoTime() - start).toMillis();
        if (expected >= 0) {
            check(id, "HTTP esperado " + expected + ", recibido " + response.statusCode(), response.statusCode() == expected);
        }
        check(id, "tiempo mayor a 2000 ms", millis < 2000);
        if (!response.body().isBlank() && !id.equals("CP-17")) {
            check(id, "Content-Type no es JSON", response.headers().firstValue("Content-Type")
                    .orElse("").startsWith("application/json"));
            json.readTree(response.body());
        }
        if (response.statusCode() >= 400) {
            String lower = response.body().toLowerCase();
            check(id, "posible exposicion interna", !lower.contains("exception")
                    && !lower.contains("stacktrace") && !lower.contains("password_hash")
                    && !lower.contains("select ") && !lower.contains("jdbc:"));
        }
        String visibleBody = body == null ? "(sin cuerpo)" : body.replace(PASSWORD, "[oculta]");
        String visibleResponse = response.body();
        if (id.equals("CP-01") && response.statusCode() == 200) {
            ObjectNode redacted = (ObjectNode) json.readTree(visibleResponse);
            redacted.put("accessToken", "[oculto]");
            visibleResponse = json.writerWithDefaultPrettyPrinter().writeValueAsString(redacted);
        }
        String content = id + "\n" + method + " " + uri(path) + "\n"
                + "Accept: application/json\n" + (body == null ? "" : "Content-Type: application/json\n")
                + (token == null ? "" : "Authorization: Bearer [oculto]\n")
                + headers + "\n\nPETICION\n" + visibleBody
                + "\n\nRESPUESTA HTTP " + response.statusCode() + " (" + millis + " ms)\n"
                + response.headers().map() + "\n" + (visibleResponse.isBlank() ? "(sin cuerpo)" : visibleResponse);
        Path directory = Path.of("target", "api-matrix");
        Files.createDirectories(directory);
        Files.writeString(directory.resolve(id + ".html"), "<!doctype html><meta charset=\"utf-8\"><title>"
                + id + "</title><style>body{font:16px monospace;margin:30px}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style><pre>"
                + escape(content) + "</pre>");
        return response;
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }

    private void check(String id, String description, boolean passed) {
        if (!passed) failures.add(id + ": " + description);
    }

    private String escape(String text) {
        return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }
}
