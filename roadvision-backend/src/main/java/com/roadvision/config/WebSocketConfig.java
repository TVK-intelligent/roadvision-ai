package com.roadvision.config;

import com.roadvision.security.JwtTokenProvider;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.util.StringUtils;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

import java.util.Arrays;
import java.util.Map;

@Configuration
@EnableWebSocketMessageBroker
@RequiredArgsConstructor
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final JwtTokenProvider jwtTokenProvider;
    private final UserDetailsService userDetailsService;

    @Value("${roadvision.cors.allowed-origins:http://localhost:5173,http://127.0.0.1:5173}")
    private String allowedOrigins;

    @Override
    public void configureMessageBroker(MessageBrokerRegistry config) {
        config.enableSimpleBroker("/topic", "/queue");
        config.setApplicationDestinationPrefixes("/app");
        config.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        String[] origins = Arrays.stream(allowedOrigins.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty() && !"*".equals(s))
                .toArray(String[]::new);

        // Hỗ trợ WebSocket thuần
        registry.addEndpoint("/ws")
                .setAllowedOrigins(origins);

        // Hỗ trợ SockJS fallback nếu trình duyệt/proxy cần
        registry.addEndpoint("/ws")
                .setAllowedOrigins(origins)
                .withSockJS();
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
                if (accessor == null) {
                    return message;
                }

                StompCommand command = accessor.getCommand();
                if (StompCommand.CONNECT.equals(command)) {
                    String authHeader = accessor.getFirstNativeHeader("Authorization");
                    if (!StringUtils.hasText(authHeader) || !authHeader.startsWith("Bearer ")) {
                        throw new MessageDeliveryException("Thiếu token xác thực cho kết nối WebSocket");
                    }
                    String jwt = authHeader.substring(7);
                    try {
                        String username = jwtTokenProvider.extractUsername(jwt);
                        Long userId = jwtTokenProvider.extractUserId(jwt);
                        UserDetails userDetails = userDetailsService.loadUserByUsername(username);
                        if (!userDetails.isEnabled() || !userDetails.isAccountNonLocked()
                                || !jwtTokenProvider.validateToken(jwt, userDetails)) {
                            throw new MessageDeliveryException("Token WebSocket không hợp lệ hoặc tài khoản đã bị khóa");
                        }
                        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                                userDetails, null, userDetails.getAuthorities());
                        auth.setDetails(Map.of("userId", userId));
                        accessor.setUser(auth);
                    } catch (MessageDeliveryException ex) {
                        throw ex;
                    } catch (Exception ex) {
                        throw new MessageDeliveryException("Xác thực WebSocket thất bại");
                    }
                } else if (StompCommand.SUBSCRIBE.equals(command)) {
                    Authentication auth = (Authentication) accessor.getUser();
                    if (auth == null || !auth.isAuthenticated()) {
                        throw new MessageDeliveryException("Chưa xác thực khi đăng ký kênh thông báo");
                    }
                    String destination = accessor.getDestination();
                    validateSubscriptionAuthorization(destination, auth);
                } else if (StompCommand.SEND.equals(command)) {
                    String destination = accessor.getDestination();
                    if (destination != null && destination.startsWith("/topic/")) {
                        throw new MessageDeliveryException("Client không được phép gửi trực tiếp lên kênh broadcast");
                    }
                }
                return message;
            }
        });
    }

    private void validateSubscriptionAuthorization(String destination, Authentication auth) {
        if (destination == null) {
            throw new MessageDeliveryException("Kênh đăng ký không hợp lệ");
        }
        boolean isAdmin = hasRole(auth, "ROLE_ADMIN");
        boolean isStaff = hasRole(auth, "ROLE_STAFF");

        if ("/topic/notifications/admin".equals(destination)) {
            if (!isAdmin) {
                throw new MessageDeliveryException("Chỉ quản trị viên mới được đăng ký kênh thông báo Admin");
            }
        } else if ("/topic/notifications/staff".equals(destination)) {
            if (!isStaff && !isAdmin) {
                throw new MessageDeliveryException("Chỉ nhân sự kỹ thuật hoặc quản trị viên mới được đăng ký kênh Staff");
            }
        } else if (destination.startsWith("/topic/notifications/user/")) {
            String targetIdStr = destination.substring("/topic/notifications/user/".length());
            Long currentUserId = extractUserId(auth);
            if (!isAdmin && (currentUserId == null || !String.valueOf(currentUserId).equals(targetIdStr))) {
                throw new MessageDeliveryException("Không được phép đăng ký kênh thông báo của người dùng khác");
            }
        } else if (!"/topic/notifications/all".equals(destination)
                && !"/topic/emergency-broadcast".equals(destination)) {
            throw new MessageDeliveryException("Kênh thông báo không được hỗ trợ: " + destination);
        }
    }

    private boolean hasRole(Authentication auth, String role) {
        return auth.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch(role::equals);
    }

    @SuppressWarnings("unchecked")
    private Long extractUserId(Authentication auth) {
        if (auth.getDetails() instanceof Map<?, ?> map) {
            Object id = map.get("userId");
            if (id instanceof Number num) {
                return num.longValue();
            }
        }
        return null;
    }
}
