buildscript {
    repositories {
        mavenCentral()
    }
    dependencies {
        classpath("org.flywaydb:flyway-database-postgresql:12.9.0")
        classpath("org.postgresql:postgresql:42.7.5")
    }
}

plugins {
    java
    id("org.springframework.boot") version "4.1.0"
    id("io.spring.dependency-management") version "1.1.7"
    id("org.flywaydb.flyway") version "12.9.0"
}

group = "com.marakicode"
version = "0.0.1-SNAPSHOT"
description = "lingo"

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(25)
    }
}

configurations {
    compileOnly {
        extendsFrom(configurations.annotationProcessor.get())
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-web")
    implementation("org.springframework.boot:spring-boot-starter-websocket")
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("org.springframework.boot:spring-boot-starter-data-jpa")
    implementation("org.springframework.boot:spring-boot-starter-validation")

    implementation("io.jsonwebtoken:jjwt-api:0.12.6")
    runtimeOnly("io.jsonwebtoken:jjwt-impl:0.12.6")
    runtimeOnly("io.jsonwebtoken:jjwt-jackson:0.12.6")

    implementation("org.flywaydb:flyway-core")
    runtimeOnly("org.flywaydb:flyway-database-postgresql:12.9.0")
    
    compileOnly("org.projectlombok:lombok")
    annotationProcessor("org.projectlombok:lombok")
    
    // MapStruct for DTO mapping
    implementation("org.mapstruct:mapstruct:1.5.5.Final")
    annotationProcessor("org.mapstruct:mapstruct-processor:1.5.5.Final")
    
    runtimeOnly("org.postgresql:postgresql")
    developmentOnly("org.springframework.boot:spring-boot-devtools")
    
    testImplementation("org.springframework.boot:spring-boot-starter-test")
    testImplementation("org.springframework.security:spring-security-test")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
    testRuntimeOnly("com.h2database:h2")
}

flyway {
    driver = "org.postgresql.Driver"
    url = project.findProperty("DB_URL")?.toString() ?: "jdbc:postgresql://localhost:5432/lingo"
    user = project.findProperty("DB_USERNAME")?.toString() ?: "postgres"
    password = project.findProperty("DB_PASSWORD")?.toString() ?: "MyP@ssword!123"
    locations = arrayOf("filesystem:src/main/resources/db/migration")
    baselineOnMigrate = true
    cleanDisabled = false
}

tasks.named("flywayClean") {
    dependsOn("classes")
}

tasks.named("flywayInfo") {
    dependsOn("classes")
}

tasks.named("flywayMigrate") {
    dependsOn("classes")
}

tasks.named("flywayBaseline") {
    dependsOn("classes")
}

tasks.named("flywayValidate") {
    dependsOn("classes")
}

tasks.named("flywayRepair") {
    dependsOn("classes")
}

tasks.withType<Test> {
    useJUnitPlatform()
}
