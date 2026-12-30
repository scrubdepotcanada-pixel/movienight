# kotlinx.serialization
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**
-keepclassmembers class app.nextmovie.data.** { *** Companion; }
-keepclasseswithmembers class app.nextmovie.data.** { kotlinx.serialization.KSerializer serializer(...); }
-keep,includedescriptorclasses class app.nextmovie.data.**$$serializer { *; }

# Credential Manager: the Play Services provider is loaded by reflection (Google sign-in).
-if class androidx.credentials.CredentialManager
-keep class androidx.credentials.playservices.** { *; }
