package com.marakicode.lingo.chat.exception;

import com.marakicode.lingo.common.exception.ResourceNotFoundException;

public class ConversationNotFoundException extends ResourceNotFoundException {

    public ConversationNotFoundException(Long id) {
        super("Conversation", "id", id);
    }
}
