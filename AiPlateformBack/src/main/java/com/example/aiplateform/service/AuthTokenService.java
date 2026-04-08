package com.example.aiplateform.service;

import com.example.aiplateform.entity.AuthToken;
import com.example.aiplateform.repository.AuthTokenRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

@Service
public class AuthTokenService {

    @Autowired
    private AuthTokenRepository authTokenRepository;

    public String issueToken(Long userId) {
        String token = UUID.randomUUID().toString();
        AuthToken authToken = new AuthToken();
        authToken.setToken(token);
        authToken.setUserId(userId);
        authToken.setCreatedAt(LocalDateTime.now());
        authToken.setExpiresAt(LocalDateTime.now().plusDays(7)); // 7 days expiration
        authTokenRepository.save(authToken);
        return token;
    }

    public Long getUserId(String token) {
        Optional<AuthToken> authTokenOpt = authTokenRepository.findByToken(token);
        if (authTokenOpt.isEmpty()) {
            return null;
        }
        AuthToken authToken = authTokenOpt.get();
        if (authToken.isExpired()) {
            authTokenRepository.delete(authToken);
            return null;
        }
        return authToken.getUserId();
    }

    public void revokeToken(String token) {
        authTokenRepository.deleteByToken(token);
    }
}
