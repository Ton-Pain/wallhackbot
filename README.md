# WallHack Android (WebView)

Полноэкранный WebView поверх https://wallrush.online с инъекцией того же GodCore-скрипта, что в расширении v1.4.

## Что внутри
- WebView + сохранение куки (логин один раз)
- `wallhack.js` — тот же парсер доски / подсветка / кольцо «думаю»
- `WallHackAndroid` bridge — запросы к `/api/move` в обход CSP
- Экран ввода ключа (шестерёнка справа сверху)

## Сборка

### GitHub Actions (рекомендуется)
1. Залей эту папку в репозиторий
2. Actions → Build APK → Run workflow
3. Скачай artifact `WallHack-APK`

### Локально
```bash
# нужен Android SDK + JDK 17
gradle wrapper --gradle-version 8.2
./gradlew assembleRelease
# APK: app/build/outputs/apk/release/app-release-unsigned.apk
```

Подпись (после сборки):
```bash
jarsigner -keystore your.keystore app-release-unsigned.apk alias
# или через Android Studio Build > Generate Signed Bundle/APK
```

## Загрузка в бота
Ответь на APK-файл в админ-группе:
```
/upload_apk
```

## Для пользователя
1. Установить APK
2. Открыть → ввести ключ из бота (кнопка «Расширение/Android»)
3. Играть на wallrush.online внутри приложения
