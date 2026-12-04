package com.universidad.climaplan.controller;

import com.universidad.climaplan.entity.Usuario;
import com.universidad.climaplan.exception.GlobalExceptionHandler;
import com.universidad.climaplan.repository.UsuarioRepository;
import com.universidad.climaplan.security.JwtService;
import com.universidad.climaplan.service.AuthService;
import com.universidad.climaplan.service.EmailVerificationService;
import com.universidad.climaplan.service.TwoFactorService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AuthRegistrationControllerTest {
    @Mock private UsuarioRepository users;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private AuthenticationManager authenticationManager;
    @Mock private JwtService jwtService;
    @Mock private EmailVerificationService verification;
    @Mock private TwoFactorService twoFactor;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        AuthService service = new AuthService(users, passwordEncoder, authenticationManager,
                jwtService, verification, twoFactor, false);
        mvc = MockMvcBuilders.standaloneSetup(new AuthController(service))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    @Test
    void newEmailIsAcceptedAndVerificationIsSent() throws Exception {
        when(users.existsByEmail("user@example.com")).thenReturn(false);
        when(passwordEncoder.encode("password123")).thenReturn("hash");
        when(users.save(any(Usuario.class))).thenAnswer(invocation -> invocation.getArgument(0));

        mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nombre\":\"Test User\",\"email\":\"user@example.com\",\"password\":\"password123\"}"))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.message").value("Si el correo puede registrarse, recibirás un código de verificación."));

        verify(users).save(any(Usuario.class));
        verify(verification).sendVerificationCode(any(Usuario.class));
    }

    @Test
    void duplicateEmailReturnsConflictWithoutCreatingUserOrOtp() throws Exception {
        when(users.existsByEmail("user@example.com")).thenReturn(true);

        mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nombre\":\"Test User\",\"email\":\"User@example.com\",\"password\":\"password123\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Este correo ya está registrado. Inicia sesión."));

        verify(users, never()).save(any(Usuario.class));
        verifyNoInteractions(verification, passwordEncoder, twoFactor);
    }
}
