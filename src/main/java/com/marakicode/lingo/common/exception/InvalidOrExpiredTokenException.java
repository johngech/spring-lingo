package com.marakicode.lingo.common.exception;

public class InvalidOrExpiredTokenException extends RuntimeException {
    public InvalidOrExpiredTokenException() {
        super("Invalid or expired token");
    }
}
