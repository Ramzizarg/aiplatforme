package com.example.aiplateform.controller;

import com.example.aiplateform.dto.CreateGenerationRequest;
import com.example.aiplateform.entity.ChatRole;
import com.example.aiplateform.entity.Conversation;
import com.example.aiplateform.entity.Generation;
import com.example.aiplateform.entity.Message;
import com.example.aiplateform.entity.User;
import com.example.aiplateform.repository.ConversationRepository;
import com.example.aiplateform.repository.GenerationRepository;
import com.example.aiplateform.repository.MessageRepository;
import com.example.aiplateform.repository.UserRepository;
import com.example.aiplateform.service.AuthTokenService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/generations")
@CrossOrigin(origins = "http://localhost:4200")
public class GenerationController {

    private final GenerationRepository generationRepository;
    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final UserRepository userRepository;
    private final AuthTokenService authTokenService;

    public GenerationController(GenerationRepository generationRepository,
                                ConversationRepository conversationRepository,
                                MessageRepository messageRepository,
                                UserRepository userRepository,
                                AuthTokenService authTokenService) {
        this.generationRepository = generationRepository;
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.userRepository = userRepository;
        this.authTokenService = authTokenService;
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestHeader(value = "Authorization", required = false) String authorization,
                                    @RequestBody CreateGenerationRequest request) {
        Long userId = resolveUserId(authorization);
        if (userId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Token invalide"));
        }

        if (request == null || request.getPrompt() == null || request.getPrompt().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Prompt manquant"));
        }

        Optional<User> userOpt = userRepository.findById(userId);
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Utilisateur non trouvé"));
        }

        Generation generation = new Generation();
        generation.setUser(userOpt.get());
        String prompt = request.getPrompt().trim();
        generation.setPrompt(prompt);
        Generation saved = generationRepository.save(generation);

        Conversation conversation = new Conversation();
        conversation.setUser(userOpt.get());
        conversation.setTitle(prompt.length() > 60 ? prompt.substring(0, 60) + "..." : prompt);
        Conversation convSaved = conversationRepository.save(conversation);

        Message message = new Message();
        message.setConversation(convSaved);
        message.setRole(ChatRole.USER);
        message.setContent(prompt);
        messageRepository.save(message);

        convSaved.setUpdatedAt(LocalDateTime.now());
        conversationRepository.save(convSaved);

        return ResponseEntity.ok(Map.of(
                "id", saved.getId(),
                "userId", userId,
                "prompt", saved.getPrompt(),
                "createdAt", saved.getCreatedAt()
        ));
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
