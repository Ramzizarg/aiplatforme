package com.example.aiplateform.controller;

import com.example.aiplateform.dto.AuthResponse;
import com.example.aiplateform.dto.ForgotPasswordRequest;
import com.example.aiplateform.dto.LoginRequest;
import com.example.aiplateform.dto.RegisterRequest;
import com.example.aiplateform.dto.SignupCodeRequest;
import com.example.aiplateform.dto.VerifySignupCodeRequest;
import com.example.aiplateform.dto.ResetPasswordRequest;
import com.example.aiplateform.entity.PendingRegistration;
import com.example.aiplateform.entity.PasswordResetToken;
import com.example.aiplateform.entity.User;
import com.example.aiplateform.repository.PendingRegistrationRepository;
import com.example.aiplateform.repository.PasswordResetTokenRepository;
import com.example.aiplateform.repository.UserRepository;
import com.example.aiplateform.service.AuthTokenService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.Random;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = "http://localhost:4200")
public class AuthController {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder passwordEncoder;

    @Autowired
    private AuthTokenService authTokenService;

    @Autowired
    private PasswordResetTokenRepository passwordResetTokenRepository;

    @Autowired
    private JavaMailSender mailSender;

    @Autowired
    private PendingRegistrationRepository pendingRegistrationRepository;

    private String generate6DigitCode() {
        int code = 100000 + new Random().nextInt(900000);
        return String.valueOf(code);
    }

    @PostMapping("/signup/send-code")
    public ResponseEntity<?> sendSignupCode(@RequestBody SignupCodeRequest request) {
        try {
            if (request == null) {
                return ResponseEntity.badRequest().body(Map.of("error", "Données manquantes"));
            }
            String email = request.getEmail() == null ? "" : request.getEmail().trim();
            String name = request.getName() == null ? "" : request.getName().trim();
            String password = request.getPassword() == null ? "" : request.getPassword();

            if (email.isBlank() || name.isBlank() || password.isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "Veuillez remplir tous les champs"));
            }
            if (password.length() < 6) {
                return ResponseEntity.badRequest().body(Map.of("error", "Le mot de passe doit contenir au moins 6 caractères"));
            }

            if (userRepository.existsByEmail(email)) {
                return ResponseEntity.badRequest().body(Map.of("error", "Un utilisateur avec cet email existe déjà"));
            }

            String code = generate6DigitCode();

            PendingRegistration pr = pendingRegistrationRepository.findByEmail(email)
                    .orElseGet(PendingRegistration::new);
            pr.setEmail(email);
            pr.setName(name);
            pr.setPasswordHash(passwordEncoder.encode(password));
            pr.setCode(code);
            pr.setVerified(false);
            pr.setExpiresAt(LocalDateTime.now().plusMinutes(10));
            pendingRegistrationRepository.save(pr);

            SimpleMailMessage message = new SimpleMailMessage();
            message.setTo(email);
            message.setSubject("Code de vérification - AiPlateforme");
            message.setText("Bonjour " + name + ",\n\n" +
                    "Votre code de vérification est : " + code + "\n\n" +
                    "Ce code expire dans 10 minutes.");
            mailSender.send(message);

            return ResponseEntity.ok(Map.of("message", "Code envoyé"));
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de l'envoi du code: " + e.getMessage()));
        }
    }

    @PostMapping("/signup/verify-code")
    @Transactional
    public ResponseEntity<?> verifySignupCode(@RequestBody VerifySignupCodeRequest request) {
        try {
            if (request == null) {
                return ResponseEntity.badRequest().body(Map.of("error", "Données manquantes"));
            }
            String email = request.getEmail() == null ? "" : request.getEmail().trim();
            String code = request.getCode() == null ? "" : request.getCode().trim();
            if (email.isBlank() || code.isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "Email et code requis"));
            }

            Optional<PendingRegistration> prOpt = pendingRegistrationRepository.findByEmail(email);
            if (prOpt.isEmpty()) {
                return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", "Aucun code trouvé pour cet email"));
            }
            PendingRegistration pr = prOpt.get();

            if (pr.getExpiresAt() == null || pr.getExpiresAt().isBefore(LocalDateTime.now())) {
                return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", "Code expiré"));
            }
            if (pr.getCode() == null || !pr.getCode().equals(code)) {
                return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", "Code invalide"));
            }
            if (userRepository.existsByEmail(email)) {
                return ResponseEntity.badRequest().body(Map.of("error", "Un utilisateur avec cet email existe déjà"));
            }

            User user = new User();
            user.setName(pr.getName());
            user.setEmail(pr.getEmail());
            user.setPassword(pr.getPasswordHash());
            User savedUser = userRepository.save(user);

            pendingRegistrationRepository.deleteByEmail(email);

            String token = authTokenService.issueToken(savedUser.getId());

            User responseUser = new User();
            responseUser.setId(savedUser.getId());
            responseUser.setName(savedUser.getName());
            responseUser.setEmail(savedUser.getEmail());
            responseUser.setRole(savedUser.getRole());
            responseUser.setPhotoUrl(savedUser.getPhotoUrl());
            responseUser.setCreatedAt(savedUser.getCreatedAt());
            responseUser.setUpdatedAt(savedUser.getUpdatedAt());

            return ResponseEntity.ok(new AuthResponse(token, "Compte vérifié", responseUser));
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la vérification: " + e.getMessage()));
        }
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody RegisterRequest request) {
        try {
            // Check if user already exists
            if (userRepository.existsByEmail(request.getEmail())) {
                return ResponseEntity.badRequest()
                    .body(Map.of("error", "Un utilisateur avec cet email existe déjà"));
            }

            if (request.getPassword() == null || request.getPassword().length() < 6) {
                return ResponseEntity.badRequest().body(Map.of("error", "Le mot de passe doit contenir au moins 6 caractères"));
            }
            
            // Create new user
            User user = new User();
            user.setName(request.getName());
            user.setEmail(request.getEmail());
            user.setPassword(passwordEncoder.encode(request.getPassword()));
            
            User savedUser = userRepository.save(user);
            
            // Generate token
            String token = authTokenService.issueToken(savedUser.getId());
            
            // Hide password in response
            savedUser.setPassword(null);
            
            return ResponseEntity.ok(new AuthResponse(
                token,
                "Compte créé avec succès",
                savedUser
            ));
            
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", "Erreur lors de la création du compte: " + e.getMessage()));
        }
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest request) {
        try {
            // Find user by email
            Optional<User> userOpt = userRepository.findByEmail(request.getEmail());
            
            if (userOpt.isEmpty()) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Email ou mot de passe incorrect"));
            }
            
            User user = userOpt.get();
            
            // Verify password
            if (!passwordEncoder.matches(request.getPassword(), user.getPassword())) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Email ou mot de passe incorrect"));
            }
            
            // Generate token
            String token = authTokenService.issueToken(user.getId());
            
            // Hide password in response
            user.setPassword(null);
            
            return ResponseEntity.ok(new AuthResponse(
                token,
                "Connexion réussie",
                user
            ));
            
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", "Erreur lors de la connexion: " + e.getMessage()));
        }
    }

    @GetMapping("/verify")
    public ResponseEntity<?> verifyToken(@RequestParam String token) {
        try {
            Long userId = authTokenService.getUserId(token);
            
            if (userId == null) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Token invalide"));
            }
            
            Optional<User> userOpt = userRepository.findById(userId);
            
            if (userOpt.isEmpty()) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Utilisateur non trouvé"));
            }
            
            User user = userOpt.get();
            user.setPassword(null); // Hide password
            
            return ResponseEntity.ok(Map.of("user", user, "valid", true));
            
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", "Erreur lors de la vérification: " + e.getMessage()));
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(@RequestHeader("Authorization") String token) {
        try {
            // Remove token from store
            authTokenService.revokeToken(token.replace("Bearer ", ""));
            return ResponseEntity.ok(Map.of("message", "Déconnexion réussie"));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", "Erreur lors de la déconnexion"));
        }
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@RequestBody ForgotPasswordRequest request) {
        try {
            if (request == null || request.getEmail() == null || request.getEmail().isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "Email manquant"));
            }

            Optional<User> userOpt = userRepository.findByEmail(request.getEmail().trim());

            if (userOpt.isPresent()) {
                User user = userOpt.get();

                PasswordResetToken prt = passwordResetTokenRepository.findByUserId(user.getId())
                        .orElseGet(PasswordResetToken::new);

                prt.setUser(user);
                prt.setToken(UUID.randomUUID().toString());
                prt.setUsed(false);
                prt.setExpiresAt(LocalDateTime.now().plusMinutes(30));
                passwordResetTokenRepository.save(prt);

                String resetLink = "http://localhost:4200/?resetToken=" + prt.getToken();

                SimpleMailMessage message = new SimpleMailMessage();
                message.setTo(user.getEmail());
                message.setSubject("Réinitialisation du mot de passe");
                message.setText("Bonjour " + user.getName() + ",\n\n" +
                        "Cliquez sur ce lien pour réinitialiser votre mot de passe :\n" +
                        resetLink + "\n\n" +
                        "Ce lien expire dans 30 minutes.");
                mailSender.send(message);

                return ResponseEntity.ok(Map.of("message", "Mail envoyé"));
            }

            return ResponseEntity.ok(Map.of("message", "Compte n'existe pas"));
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de l'envoi de l'email: " + e.getMessage()));
        }
    }

    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(@RequestBody ResetPasswordRequest request) {
        try {
            if (request == null || request.getToken() == null || request.getToken().isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "Token manquant"));
            }
            if (request.getNewPassword() == null || request.getNewPassword().length() < 6) {
                return ResponseEntity.badRequest().body(Map.of("error", "Le mot de passe doit contenir au moins 6 caractères"));
            }

            Optional<PasswordResetToken> tokenOpt = passwordResetTokenRepository.findByToken(request.getToken().trim());
            if (tokenOpt.isEmpty()) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Token invalide"));
            }

            PasswordResetToken prt = tokenOpt.get();
            if (prt.isUsed()) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Token déjà utilisé"));
            }
            if (prt.getExpiresAt() == null || prt.getExpiresAt().isBefore(LocalDateTime.now())) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Token expiré"));
            }

            User user = prt.getUser();
            user.setPassword(passwordEncoder.encode(request.getNewPassword()));
            userRepository.save(user);

            prt.setUsed(true);
            passwordResetTokenRepository.save(prt);

            return ResponseEntity.ok(Map.of("message", "Mot de passe réinitialisé"));
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la réinitialisation: " + e.getMessage()));
        }
    }
}
