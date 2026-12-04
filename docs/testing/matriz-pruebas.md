# Matriz de pruebas de la API ClimaPlan

## Ejecución

- Fecha: 3 de diciembre de 2026, aproximadamente 22:41 (UTC-06:00). Las capturas CP-10 y CP-14 corresponden a una repetición a las 22:48, con los mismos resultados.
- Contrato de referencia: [OpenAPI](../openapi.yaml). Las rutas de esta matriz figuran en dicho documento; `OPTIONS` es una petición preflight de CORS sobre una ruta documentada, no una operación OpenAPI.
- Entorno: Spring Boot en puerto aleatorio de localhost, servidor HTTP real y base H2 en memoria, creada y destruida para esta ejecución. Se insertó directamente un usuario verificado `ROLE_USER` de prueba; no se probó el envío real de correo ni la verificación OTP. No se usaron datos de la base PostgreSQL local.
- Ejecutor: [ApiMatrixIntegrationTest](../../backend/src/test/java/com/universidad/climaplan/ApiMatrixIntegrationTest.java), JUnit y `java.net.http.HttpClient`. Las imágenes muestran el registro HTML de las peticiones y respuestas **reales**, no una interfaz de Postman; se ocultan contraseña y JWT. Un 204 y los preflight no tienen necesariamente cuerpo JSON.
- Límite orientativo de esta ejecución local: cada solicitud debe tardar menos de 2000 ms; no es una prueba de carga ni un acuerdo de servicio.
- Modo de ejecución: la matriz es una prueba de auditoría etiquetada `@Tag("api-matrix")`, excluida de `./mvnw -B test` (y de CI) y ejecutada bajo demanda con `./mvnw -B -Papi-matrix test` desde `backend`. Actualmente documenta cuatro no conformidades (CP-08, CP-09, CP-15 y CP-20), por lo que ese perfil termina con código 1 mientras sigan abiertas.
- Resultado: **16 casos conformes y 4 no conformes**, de 20 ejecutados. La prueba JUnit agrupa los 20 casos en un flujo y termina con código de salida 1 porque hay cuatro discrepancias.

## Datos y secuencia

El usuario de prueba inicia sesión. Para crear un plan se envía:

```json
{"titulo":"Paseo","ciudad":"Madrid","fecha":"2030-12-01","tipoActividad":"Caminata","notas":"Prueba"}
```

Los casos CP-02 a CP-06 usan el identificador devuelto al crear el plan; la actualización cambia el título a `Paseo actualizado`. Las peticiones protegidas llevan el JWT del usuario, salvo indicación contraria. La prueba destruye la base H2 al terminar.

## Casos y resultados

| ID / evidencia | Categoría | Petición y datos relevantes | Resultado esperado | Observado | Resultado |
|---|---|---|---|---|---|
| [CP-01](evidencias/CP-01.png) | Funcional | `POST /api/v1/auth/login`, credenciales del usuario de prueba | 200, JWT y datos de usuario | 200 | Conforme |
| [CP-02](evidencias/CP-02.png) | Funcional | `POST /api/v1/plans`, plan válido | 201, ID y título correcto | 201 | Conforme |
| [CP-03](evidencias/CP-03.png) | Funcional | `GET /api/v1/plans/{id}` | 200, título creado persistido | 200 | Conforme |
| [CP-04](evidencias/CP-04.png) | Funcional | `PUT /api/v1/plans/{id}`, título actualizado | 200, título actualizado | 200 | Conforme |
| [CP-05](evidencias/CP-05.png) | Funcional | `DELETE /api/v1/plans/{id}` | 204, sin cuerpo | 204 | Conforme |
| [CP-06](evidencias/CP-06.png) | Lógica | `GET /api/v1/plans/{id}` después de eliminar | 404 | 404 | Conforme |
| [CP-07](evidencias/CP-07.png) | Esquema | `POST /api/v1/plans`, título vacío | 400 | 400 | Conforme |
| [CP-08](evidencias/CP-08.png) | Esquema | `POST /api/v1/plans`, fecha `2030-99-99` | 400/422 | 500 | **No conforme** |
| [CP-09](evidencias/CP-09.png) | Esquema | `POST /api/v1/plans`, JSON incompleto `{"titulo":` | 400/422 | 500 | **No conforme** |
| [CP-10](evidencias/CP-10.png) | Esquema | `POST /api/v1/auth/login`, correo `no-es-correo` | 400 | 400 | Conforme |
| [CP-11](evidencias/CP-11.png) | Acceso | `GET /api/v1/plans`, sin token | 401 | 401 | Conforme |
| [CP-12](evidencias/CP-12.png) | Acceso | `GET /api/v1/plans`, token alterado | 401 | 401 | Conforme |
| [CP-13](evidencias/CP-13.png) | Acceso | `GET /api/v1/users/1`, rol `ROLE_USER` | 403 | 403 | Conforme |
| [CP-14](evidencias/CP-14.png) | Inyección | `POST /api/v1/auth/login`, correo `' OR 1=1 --` | 400, sin autenticar | 400 | Conforme para esta entrada |
| [CP-15](evidencias/CP-15.png) | Sanitización | `POST /api/v1/plans`, título `<script>alert(1)</script>` | 400/422 o título sanitizado | 201 y título devuelto sin sanitizar | **No conforme** |
| [CP-16](evidencias/CP-16.png) | CORS | `OPTIONS /api/v1/auth/login`, origen `http://localhost:5173` | 200 y `Access-Control-Allow-Origin` coincidente | 200, origen coincidente | Conforme |
| [CP-17](evidencias/CP-17.png) | CORS | `OPTIONS /api/v1/auth/login`, origen `https://untrusted.example.com` | 403 sin autorización del origen | 403, sin cabecera de autorización | Conforme |
| [CP-18](evidencias/CP-18.png) | Estabilidad | `GET /api/v1/plans` después de entradas inválidas | 200 y lista JSON | 200 | Conforme |
| [CP-19](evidencias/CP-19.png) | Lógica | `POST /api/v1/auth/register`, correo ya registrado | 409 | 409 | Conforme |
| [CP-20](evidencias/CP-20.png) | Tipo de dato | `GET /api/v1/plans/no-es-numero` | 400/422 | 500 | **No conforme** |

Para respuestas con cuerpo, excepto CP-17, se verificó JSON y `Content-Type: application/json`. En CP-17 Spring CORS devuelve texto `Invalid CORS request`, no JSON. Los 20 tiempos observados fueron inferiores a 2000 ms; CP-01 fue el mayor, con 1491 ms. No se observaron las cadenas `Exception`, `stacktrace`, `password_hash`, `select ` ni `jdbc:` en las respuestas de error: esta comprobación puntual no demuestra ausencia de toda filtración.

## Hallazgos y límites

1. **CP-08, CP-09 y CP-20:** los errores de deserialización o conversión producen 500 con JSON genérico, aunque son entradas del cliente y deberían producir 400 o 422. El servidor continuó respondiendo en CP-18. No se modificó el código de producción.
2. **CP-15:** la API acepta y devuelve la etiqueta literalmente, contraviniendo el criterio de rechazo o sanitización de esta entrega. Esto por sí solo **no demuestra XSS explotable**: dependería de cómo un consumidor inserte ese texto en HTML. La prueba no evaluó la renderización del frontend.
3. La inyección de CP-14 se rechazó como correo inválido; no prueba exhaustivamente la resistencia a SQL injection. No se probó token expirado, acceso cruzado a planes, ni una base PostgreSQL real.
4. CP-17 demuestra que el preflight rechazado no usa JSON; no se verificaron todos los verbos incorrectos ni el contrato completo de todas las rutas.
5. La línea base `.\mvnw.cmd test`, ejecutada desde `backend`, terminó con código 1: 139 pruebas, 0 fallos de aserción, 1 error y 0 omitidas. `ClimaplanApplicationTests.contextLoads` no arrancó porque PostgreSQL rechazó la autenticación del usuario configurado. No se intentó modificar esa base ni sus credenciales.
6. Docker estaba instalado, pero su daemon no respondió a `docker info`. Por eso la ejecución aislada usó H2; los resultados no garantizan equivalencia con PostgreSQL. Node.js disponible: v24.14.0.

## Reproducir

Desde `backend`:

```powershell
.\mvnw.cmd -Papi-matrix test
```

El servidor usa un puerto aleatorio y genera una clave y una contraseña efímeras para cada ejecución; no necesita servicios externos. La prueba genera registros HTML en `backend\target\api-matrix` antes de informar las discrepancias. Su salida 1 es esperada mientras persistan los casos no conformes, no indica que todos los casos hayan fallado. Las capturas incluidas corresponden a la ejecución indicada arriba; una nueva ejecución puede cambiar puerto, tiempos y resultados y requiere volver a capturarlas.
