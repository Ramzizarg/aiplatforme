package com.example.aiplateform.controller;

import com.example.aiplateform.dto.AdminCreateUserRequest;
import com.example.aiplateform.dto.AdminUpdateUserRequest;
import com.example.aiplateform.entity.User;
import com.example.aiplateform.entity.UserRole;
import com.example.aiplateform.repository.UserRepository;
import com.example.aiplateform.service.AuthTokenService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/admin/users")
@CrossOrigin(origins = "http://localhost:4200")
public class AdminUserController {

    private final UserRepository userRepository;
    private final AuthTokenService authTokenService;
    private final BCryptPasswordEncoder passwordEncoder;

    public AdminUserController(UserRepository userRepository,
                               AuthTokenService authTokenService,
                               BCryptPasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.authTokenService = authTokenService;
        this.passwordEncoder = passwordEncoder;
    }

    @GetMapping
    public ResponseEntity<?> listUsers(@RequestHeader(value = "Authorization", required = false) String authorization) {
        User admin = resolveAdmin(authorization);
        if (admin == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Accès refusé"));
        }

        List<User> users = userRepository.findAll();
        users.sort(Comparator.comparing(User::getId, Comparator.nullsLast(Long::compareTo)));

        List<Map<String, Object>> response = new ArrayList<>();
        for (User u : users) {
            response.add(toSafeUser(u));
        }

        Map<String, Object> payload = new HashMap<>();
        payload.put("users", response);
        return ResponseEntity.ok(payload);
    }

    @PostMapping
    public ResponseEntity<?> createUser(@RequestHeader(value = "Authorization", required = false) String authorization,
                                        @RequestBody AdminCreateUserRequest request) {
        User admin = resolveAdmin(authorization);
        if (admin == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Accès refusé"));
        }

        if (request == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Données manquantes"));
        }

        String name = request.getName() == null ? "" : request.getName().trim();
        String email = request.getEmail() == null ? "" : request.getEmail().trim();
        String password = request.getPassword() == null ? "" : request.getPassword();
        String role = request.getRole() == null ? "USER" : request.getRole().trim();

        if (name.isBlank() || email.isBlank() || password.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Veuillez remplir tous les champs"));
        }
        if (password.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("error", "Le mot de passe doit contenir au moins 6 caractères"));
        }
        if (userRepository.existsByEmail(email)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Un utilisateur avec cet email existe déjà"));
        }

        User user = new User();
        user.setName(name);
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(password));
        user.setRole(parseRole(role));

        User saved = userRepository.save(user);
        return ResponseEntity.ok(Map.of("user", toSafeUser(saved)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> updateUser(@RequestHeader(value = "Authorization", required = false) String authorization,
                                        @PathVariable Long id,
                                        @RequestBody AdminUpdateUserRequest request) {
        User admin = resolveAdmin(authorization);
        if (admin == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Accès refusé"));
        }

        if (id == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "ID manquant"));
        }

        Optional<User> userOpt = userRepository.findById(id);
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Utilisateur non trouvé"));
        }

        if (request == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Données manquantes"));
        }

        User user = userOpt.get();

        if (request.getName() != null) {
            String name = request.getName().trim();
            if (!name.isBlank()) {
                user.setName(name);
            }
        }

        if (request.getEmail() != null) {
            String email = request.getEmail().trim();
            if (email.isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "Email invalide"));
            }
            Optional<User> existing = userRepository.findByEmail(email);
            if (existing.isPresent() && !existing.get().getId().equals(user.getId())) {
                return ResponseEntity.badRequest().body(Map.of("error", "Un utilisateur avec cet email existe déjà"));
            }
            user.setEmail(email);
        }

        if (request.getPassword() != null && !request.getPassword().isBlank()) {
            if (request.getPassword().length() < 6) {
                return ResponseEntity.badRequest().body(Map.of("error", "Le mot de passe doit contenir au moins 6 caractères"));
            }
            user.setPassword(passwordEncoder.encode(request.getPassword()));
        }

        if (request.getRole() != null && !request.getRole().isBlank()) {
            user.setRole(parseRole(request.getRole().trim()));
        }

        User saved = userRepository.save(user);
        return ResponseEntity.ok(Map.of("user", toSafeUser(saved)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteUser(@RequestHeader(value = "Authorization", required = false) String authorization,
                                        @PathVariable Long id) {
        User admin = resolveAdmin(authorization);
        if (admin == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Accès refusé"));
        }

        if (id == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "ID manquant"));
        }

        if (admin.getId() != null && admin.getId().equals(id)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Impossible de supprimer votre propre compte"));
        }

        Optional<User> userOpt = userRepository.findById(id);
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Utilisateur non trouvé"));
        }

        userRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "Utilisateur supprimé"));
    }

    private User resolveAdmin(String authorization) {
        Long userId = resolveUserId(authorization);
        if (userId == null) {
            return null;
        }

        Optional<User> userOpt = userRepository.findById(userId);
        if (userOpt.isEmpty()) {
            return null;
        }

        User user = userOpt.get();
        UserRole role = user.getRole();
        if (role == null || role != UserRole.ADMIN) {
            return null;
        }

        return user;
    }

    private Long resolveUserId(String authorization) {
        if (authorization == null || authorization.isBlank()) {
            return null;
        }

        String token = authorization;
        if (authorization.startsWith("Bearer ")) {
            token = authorization.substring("Bearer ".length());
        }

        return authTokenService.getUserId(token);
    }

    private UserRole parseRole(String role) {
        if (role == null) {
            return UserRole.USER;
        }
        String normalized = role.trim().toUpperCase();
        if (normalized.equals("ADMIN")) {
            return UserRole.ADMIN;
        }
        return UserRole.USER;
    }

    private Map<String, Object> toSafeUser(User user) {
        Map<String, Object> safe = new HashMap<>();
        safe.put("id", user.getId());
        safe.put("name", user.getName());
        safe.put("email", user.getEmail());
        safe.put("role", user.getRole() == null ? UserRole.USER.name() : user.getRole().name());
        safe.put("photoUrl", user.getPhotoUrl());
        safe.put("createdAt", user.getCreatedAt());
        safe.put("updatedAt", user.getUpdatedAt());
        return safe;
    }
}
