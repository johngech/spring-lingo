package com.marakicode.lingo.auth;

import java.security.Principal;

public record AuthUser(Long userId) implements Principal {

    @Override
    public String getName() {
        return userId.toString();
    }
}
