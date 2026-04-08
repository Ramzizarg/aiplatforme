package com.example.aiplateform.controller;

import com.example.aiplateform.entity.Document;
import com.example.aiplateform.entity.User;
import com.example.aiplateform.repository.DocumentRepository;
import com.example.aiplateform.repository.UserRepository;
import com.example.aiplateform.service.AuthTokenService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/documents")
@CrossOrigin(origins = "http://localhost:4200")
public class DocumentController {

    private final DocumentRepository documentRepository;
    private final UserRepository userRepository;
    private final AuthTokenService authTokenService;

    public DocumentController(DocumentRepository documentRepository,
                              UserRepository userRepository,
                              AuthTokenService authTokenService) {
        this.documentRepository = documentRepository;
        this.userRepository = userRepository;
        this.authTokenService = authTokenService;
    }

    @PostMapping(value = "/upload", consumes = "multipart/form-data")
    public ResponseEntity<?> upload(@RequestHeader(value = "Authorization", required = false) String authorization,
                                    @RequestParam("file") MultipartFile file) {
        try {
            Long userId = resolveUserId(authorization);
            if (userId == null) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Token invalide"));
            }

            if (file == null || file.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of("error", "Fichier manquant"));
            }

            Optional<User> userOpt = userRepository.findById(userId);
            if (userOpt.isEmpty()) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Utilisateur non trouvé"));
            }

            Document doc = new Document();
            doc.setUser(userOpt.get());
            doc.setFilename(file.getOriginalFilename() == null ? "file" : file.getOriginalFilename());
            doc.setContentType(file.getContentType() == null ? "application/octet-stream" : file.getContentType());
            doc.setSize(file.getSize());
            doc.setData(file.getBytes());

            Document saved = documentRepository.save(doc);

            return ResponseEntity.ok(Map.of(
                    "id", saved.getId(),
                    "filename", saved.getFilename(),
                    "contentType", saved.getContentType(),
                    "size", saved.getSize(),
                    "createdAt", saved.getCreatedAt()
            ));
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de l'upload: " + e.getMessage()));
        }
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
