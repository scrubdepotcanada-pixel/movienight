# kotlinx.serialization
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**
-keepclassmembers class app.nextmovie.data.** { *** Companion; }
-keepclasseswithmembers class app.nextmovie.data.** { kotlinx.serialization.KSerializer serializer(...); }
-keep,includedescriptorclasses class app.nextmovie.data.**$$serializer { *; }
