package com.example.aiplateform.config;

import com.example.aiplateform.entity.User;
import com.example.aiplateform.repository.UserRepository;
import com.example.aiplateform.service.AuthTokenService;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;

@Component
public class OAuth2SuccessHandler implements AuthenticationSuccessHandler {

    private final UserRepository userRepository;
    private final AuthTokenService authTokenService;
    private final BCryptPasswordEncoder passwordEncoder;

    public OAuth2SuccessHandler(UserRepository userRepository,
                               AuthTokenService authTokenService,
                               BCryptPasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.authTokenService = authTokenService;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response, Authentication authentication)
            throws IOException, ServletException {

        Object principal = authentication.getPrincipal();
        if (!(principal instanceof OAuth2User oAuth2User)) {
            response.sendRedirect("http://localhost:4200/?error=oauth_invalid_principal");
            return;
        }

        Map<String, Object> attrs = oAuth2User.getAttributes();

        String email = asString(attrs.get("email"));
        String name = asString(attrs.get("name"));
        String login = asString(attrs.get("login")); // GitHub
        String picture = asString(attrs.get("picture")); // Google
        String avatarUrl = asString(attrs.get("avatar_url")); // GitHub
        String photoUrl = (picture != null && !picture.isBlank()) ? picture : avatarUrl;

        if (name == null || name.isBlank()) {
            name = (login != null && !login.isBlank()) ? login : "Utilisateur";
        }

        // GitHub may not return email if it's private; create a deterministic placeholder.
        if (email == null || email.isBlank()) {
            if (login != null && !login.isBlank()) {
                email = login + "@github.local";
            } else {
                email = "user-" + System.currentTimeMillis() + "@oauth.local";
            }
        }

        final String finalEmail = email;
        final String finalName = name;
        final String finalPhotoUrl = photoUrl;

        User user = userRepository.findByEmail(finalEmail).orElseGet(() -> {
            User u = new User();
            u.setName(finalName);
            u.setEmail(finalEmail);
            u.setPhotoUrl(finalPhotoUrl);
            u.setPassword(passwordEncoder.encode("oauth2:" + System.currentTimeMillis()));
            return userRepository.save(u);
        });

        if (user.getPhotoUrl() == null && finalPhotoUrl != null && !finalPhotoUrl.isBlank()) {
            user.setPhotoUrl(finalPhotoUrl);
            user = userRepository.save(user);
        }

        String token = authTokenService.issueToken(user.getId());

        String redirectUrl = "http://localhost:4200/?token=" + URLEncoder.encode(token, StandardCharsets.UTF_8)
                + "&name=" + URLEncoder.encode(user.getName() == null ? "" : user.getName(), StandardCharsets.UTF_8);

        response.sendRedirect(redirectUrl);
    }

    private String asString(Object value) {
        return value == null ? null : String.valueOf(value);
    }
}
