package com.marakicode.lingo.user.mapper;

import com.marakicode.lingo.user.User;
import com.marakicode.lingo.user.dto.UserProfile;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.factory.Mappers;

@Mapper(componentModel = "spring")
public interface UserMapper {
    
    @Mapping(source = "profile.firstName", target = "firstName")
    @Mapping(source = "profile.lastName", target = "lastName")
    @Mapping(source = "profile.bio", target = "bio")
    @Mapping(source = "profile.avatarUrl", target = "avatarUrl")
    @Mapping(source = "profile.nativeLanguage", target = "nativeLanguage")
    @Mapping(source = "profile.learningLanguage", target = "learningLanguage")
    UserProfile toDto(User user);
}