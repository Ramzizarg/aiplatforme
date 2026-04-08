package com.example.aiplateform.controller;

import com.example.aiplateform.entity.Conversation;
import com.example.aiplateform.entity.Message;
import com.example.aiplateform.repository.ConversationRepository;
import com.example.aiplateform.repository.MessageRepository;
import com.example.aiplateform.service.AuthTokenService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/conversations")
@CrossOrigin(originPatterns = "http://localhost:*")
public class ConversationUserController {

    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final AuthTokenService authTokenService;

    public ConversationUserController(ConversationRepository conversationRepository,
            MessageRepository messageRepository,
            AuthTokenService authTokenService) {
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.authTokenService = authTokenService;
    }

    @Transactional(readOnly = true)
    @GetMapping("/me")
    public ResponseEntity<?> getMyConversations(
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        Long userId = resolveUserId(authorization);
        if (userId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Token invalide"));
        }

        List<Conversation> conversations = conversationRepository.findByUserIdOrderByUpdatedAtDesc(userId);
        List<Map<String, Object>> payload = new ArrayList<>();
        for (Conversation c : conversations) {
            Map<String, Object> row = new HashMap<>();
            row.put("id", c.getId());
            row.put("title", c.getTitle());
            row.put("createdAt", c.getCreatedAt());
            row.put("updatedAt", c.getUpdatedAt());
            row.put("messageCount", messageRepository.countByConversationId(c.getId()));
            payload.add(row);
        }

        return ResponseEntity.ok(Map.of("conversations", payload));
    }

    @Transactional(readOnly = true)
    @GetMapping("/{conversationId}/messages")
    public ResponseEntity<?> getConversationMessages(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable Long conversationId) {
        Long userId = resolveUserId(authorization);
        if (userId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Token invalide"));
        }

        Optional<Conversation> convOpt = conversationRepository.findById(conversationId);
        if (convOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Conversation non trouvée"));
        }

        // Security: only allow access to user's own conversations
        Conversation conv = convOpt.get();
        if (!conv.getUser().getId().equals(userId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Accès refusé"));
        }

        List<Message> messages = messageRepository.findByConversationIdOrderByCreatedAtAsc(conversationId);
        List<Map<String, Object>> payload = new ArrayList<>();
        for (Message m : messages) {
            Map<String, Object> row = new HashMap<>();
            row.put("id", m.getId());
            row.put("role", m.getRole() == null ? null : m.getRole().name());
            row.put("content", m.getContent());
            row.put("createdAt", m.getCreatedAt());
            payload.add(row);
        }

        return ResponseEntity.ok(Map.of("messages", payload, "conversationId", conversationId));
    }

    private Long resolveUserId(String authorization) {
        if (authorization == null || authorization.isBlank())
            return null;
        String token = authorization.startsWith("Bearer ") ? authorization.substring(7) : authorization;
        return authTokenService.getUserId(token);
    }
}
