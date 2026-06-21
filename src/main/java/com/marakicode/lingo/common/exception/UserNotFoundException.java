package com.marakicode.lingo.common.exception;

public class UserNotFoundException extends ResourceNotFoundException {
    public UserNotFoundException() {
        super("User", "id", "unknown");
    }

    public UserNotFoundException(Long id) {
        super("User", "id", id);
    }
}
