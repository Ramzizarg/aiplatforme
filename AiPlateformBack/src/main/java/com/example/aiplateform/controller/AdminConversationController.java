package com.example.aiplateform.controller;

import com.example.aiplateform.entity.Conversation;
import com.example.aiplateform.entity.Message;
import com.example.aiplateform.entity.User;
import com.example.aiplateform.entity.UserRole;
import com.example.aiplateform.repository.ConversationRepository;
import com.example.aiplateform.repository.MessageRepository;
import com.example.aiplateform.repository.UserRepository;
import com.example.aiplateform.service.AuthTokenService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.*;
import org.springframework.transaction.annotation.Transactional;

@RestController
@RequestMapping("/api/admin/conversations")
@CrossOrigin(originPatterns = "http://localhost:*")
public class AdminConversationController {

    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final UserRepository userRepository;
    private final AuthTokenService authTokenService;

    public AdminConversationController(ConversationRepository conversationRepository,
            MessageRepository messageRepository,
            UserRepository userRepository,
            AuthTokenService authTokenService) {
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.userRepository = userRepository;
        this.authTokenService = authTokenService;
    }

    @Transactional(readOnly = true)
    @GetMapping("/user/{userId}")
    public ResponseEntity<?> listUserConversations(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable Long userId) {
        try {
            User admin = resolveAdmin(authorization);
            if (admin == null) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Accès refusé"));
            }

            if (userId == null) {
                return ResponseEntity.badRequest().body(Map.of("error", "ID manquant"));
            }

            if (userRepository.findById(userId).isEmpty()) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Utilisateur non trouvé"));
            }

            List<Conversation> conversations = conversationRepository.findByUserIdOrderByUpdatedAtDesc(userId);
            List<Map<String, Object>> payload = new ArrayList<>();
            for (Conversation c : conversations) {
                Map<String, Object> row = new HashMap<>();
                row.put("id", c.getId());
                row.put("userId", userId);
                row.put("title", c.getTitle());
                row.put("createdAt", c.getCreatedAt());
                row.put("updatedAt", c.getUpdatedAt());
                row.put("messageCount", messageRepository.countByConversationId(c.getId()));
                payload.add(row);
            }

            Map<String, Object> out = new HashMap<>();
            out.put("conversations", payload);
            return ResponseEntity.ok(out);
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur serveur", "details", String.valueOf(e.getMessage())));
        }
    }

    @Transactional(readOnly = true)
    @GetMapping("/{conversationId}/messages")
    public ResponseEntity<?> listConversationMessages(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable Long conversationId) {
        try {
            User admin = resolveAdmin(authorization);
            if (admin == null) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Accès refusé"));
            }

            if (conversationId == null) {
                return ResponseEntity.badRequest().body(Map.of("error", "ID manquant"));
            }

            Optional<Conversation> convOpt = conversationRepository.findById(conversationId);
            if (convOpt.isEmpty()) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Conversation non trouvée"));
            }

            List<Message> messages = messageRepository.findByConversationIdOrderByCreatedAtAsc(conversationId);
            List<Map<String, Object>> payload = new ArrayList<>();
            for (Message m : messages) {
                Map<String, Object> row = new HashMap<>();
                row.put("id", m.getId());
                row.put("conversationId", conversationId);
                row.put("role", m.getRole() == null ? null : m.getRole().name());
                row.put("content", m.getContent());
                row.put("createdAt", m.getCreatedAt());
                payload.add(row);
            }

            Map<String, Object> out = new HashMap<>();
            out.put("messages", payload);
            return ResponseEntity.ok(out);
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur serveur", "details", String.valueOf(e.getMessage())));
        }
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
}
