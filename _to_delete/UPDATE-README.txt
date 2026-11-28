CrossDx update: medical requests and cases

1. Stop the app:            docker compose down
2. Extract this zip into C:\projects\crossdxproject, replacing files when asked.
3. DELETE this old file, which the update replaces (the app will not type-check with it):
      src\lib\services\cases.ts
4. Start the app:            docker compose up -d --build
   Migration 0005 runs on start. It moves your existing requests, cases, specialists and
   opinions into the new tables; nothing is deleted.
5. (Optional) Delete this file, UPDATE-README.txt.
