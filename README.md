This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

<!-- Portal flow -->

app/page.tsx

- มี Navbar เพื่อไปยัง /portal/login และ /portal/dashboard
- มีคู่มือสำหรับใช้งาน

components/portal/PortalNavbar.tsx

- fetch /api/portal/me => สำเร็จ setuser เพื่อนำไปแสดงผล user
- ถ้า login อยู่แล้ว แสดงปุ่ม logout แทนพร้อมแสดงรูป profile

app/api/portal/me/route.ts

1. อ่านค่า cookie จาก user_id
2. query users แล้ว include field identities มาด้วย เพื่อดึงข้อมูลจาก user_identities
3. เช็ก role ว่าเป็น APP_OWNER หรือ ADMIN
4. ส่ง user กลับเป็น JSON

app/api/portal/logout/route.ts

1. รับ POST set cookies user_id เป็นค่าว่าง maxAge: 0 แล้วส่ง response { ok: true }

app/portal/login/page.tsx

1.  useEffect เพื่อ fetch /api/portal/me ถ้า login อยู่แล้ว คือมี user router.replace("/portal/dashboard")
2.  ถ้ายังไม่ login → แสดงปุ่ม login ด้วย provider

app/portal/auth

- /google/route.ts
- /facebook/route.ts

1.  อ่าน return_to สร้าง redirectUri = /portal/auth/callback/[provider]
2.  pack state สร้าง [provider] OAuth URL
3.  redirect browser ไป [provider]

- [provider] จะส่ง code กลับมา พร้อม state มาที่ redirectUri

app/portal/auth/callback

- /google/route.ts
- /facebook/route.ts

1.  รับ code + state ที่มากจาก ฝั่ง provider
2.  decode state เอา code ไปแลก access token กับ provider
3.  เอา access token ไปดึง profile จาก provider
4.  หา/สร้าง user ถ้ามีแล้ว update ถ้าไม่มีสร้างใหม่
5.  หา/สร้าง UserIdentity ถ้ามีแล้ว update ถ้าไม่มีสร้างใหม่
6.  upsert UserProviderToken
7.  set role เป็น APP_OWNER
8.  set cookies user_id
9.  redirect ไป /portal/dashboard

app/portal/dashboard/page.tsx

app/portal/auth

- /line/route.ts

1. อ่าน returnTo และสร้าง nonce แบบสุ่ม
2. pack state แล้วสร้าง url เพื่อยิงไป line ที่ set state เป็น params ไปด้วย
3. redirect ไป line

- [provider] จะส่ง code กลับมา พร้อม state มาที่ redirectUri

app/portal/auth/callback

- /line/route.ts

1.  รับ code + state ที่มากจาก ฝั่ง provider
2.  decode state เอา code ไปแลก access token กับ provider
3.  fetch ไปดึง /v2/profile ถ้ามี id_token ก็ verify เพิ่ม
4.  ได้ userId, displayName, pictureUrl, statusMessage
5.  หา/สร้าง user ถ้ามีแล้ว update ถ้าไม่มีสร้างใหม่
6.  หา/สร้าง UserIdentity ถ้ามีแล้ว update ถ้าไม่มีสร้างใหม่
7.  upsert UserProviderToken
8.  set role เป็น APP_OWNER
9.  set cookies user_id
10. redirect ไป /portal/dashboard

app/portal/dashboard/page.tsx

1. fetch "/api/portal/me" ถ้า login อยู่ fetch "/api/portal/apps"
   แล้วแสดง app list
2. ถ้ายังไม่ login แสดง guset mode ว่า You are not logged in yet,
   app = 0 ,
3. ถ้ากด create => พาไป login

<!-- Portal app management flow (API) -->

app/api/portal/apps/route.ts

GET

1. อ่าน user_id
2. query authApp.findMany({ where: { ownerUserId } })
3. ส่ง list app กลับ

POST

1.  อ่าน body validate ด้วย validatePortalAppInput
2.  generate appKey เช็กว่า appKey ซ้ำไหม
3.  create auth_apps ผูก ownerUserId กับ user ปัจจุบัน

lib/portal-app-validation.ts
Helper ตรวจค่าที่ user กรอกตอน create/edit app

1. appName ห้ามว่าง
2. callbackUrl ต้องเป็น URL จริง
3. defaultReturnTo ต้องขึ้นต้นด้วย /
4. allowedProviders ต้องมีอย่างน้อย 1 ตัว

app/portal/apps/new/page.tsx
Flow ตอนเข้ามา

1. ตอนเข้า page จะเช็ก /api/portal/me
2. ถ้ายังไม่ (ไม่มี user) login → ไป /portal/login
3. ถ้าสำเร็จ → ไป /portal/apps/[id]

app/api/portal/apps/[id]/route.ts
Flow

1. อ่าน user_id
2. query app โดย where id และ ownerUserId (ทั้ง2ตรงต้องเพื่อเช็คว่าของ user นี้จริงมั้ย ด้วย) ถ้าไม่เจอ 404

Patch

1.  อ่าน user_id
2.  หา app ด้วย id + ownerUserId ถ้าไม่เจอ → 404
3.  update เฉพาะ field ที่ส่งมา

app/portal/apps/[id]/page.tsx
หน้าแก้ไขข้อมูล app
Flow

1.  fetch /api/portal/apps/[id]
2.  ถ้า 401 → ไป login , ถ้า 404 → กลับ dashboard
3.  ถ้าเจอ → แสดงฟอร์มแก้ไข

ตอนกด save

1. ยิง PATCH /api/portal/apps/[id] ถ้าสำเร็จ → alert หรือ update state

app/portal/apps/[id]/integration/page.tsx
หน้า Integration Guide ของ app
Flow

1. fetch /api/portal/apps/[id] โดย api นี้จะเช็คว่า ถ้าไม่ใช่เจ้าของ → จะไม่ได้ข้อมูล
2. function SnippetBlock() ไว้สร้าง snippet แสดงปุ่ม copy

<!-- Client app SSO flow -->

เมื่อ owner สร้าง app แล้ว จะได้ appKey

app/auth/login
-/google/route.ts
-/facebook/route.ts
-/line/route.ts

route นี้เริ่ม login สำหรับ client app

1. อ่าน app_key query auth_apps
2. เช็กว่า app นี้มีจริงไหม isActive มั้ย
3. เช็กว่าเปิด provider นี้ไหม
4. pack state
5. สร้าง url และ redirect ไป provider นั้นๆ

app/auth/callback
-/google/route.ts
-/facebook/route.ts
-/line/route.ts

callback ของ client app flow

1. รับ code + state decodeState
2. query app จาก app_key
3. fetch ไป provider ไปแลก token
4. ดึง profile ด้วยการ fetch ไปหา userinfo ได้ meRes
5. หา/สร้าง user ถ้ามีแล้ว update ถ้าไม่มีสร้างใหม่
6. หา/สร้าง UserIdentity ถ้ามีแล้ว update ถ้าไม่มีสร้างใหม่
7. upsert userProviderToken
8. สร้าง rawCode ด้วยการสุ่มเลข
9. hash เป็น codeHash
10. create authCode
11. redirect ไป callback_url ของ app

<!-- ฝั่งเว็บลูก -->

/auth/callback

1. รับ code รับ state
2. decode state
3. เรียก /api/auth/redeem
4. ถ้าสำเร็จ → set session ของเว็บลูก
5. redirect ไป returnTo

/api/auth/redeem

1. รับ code
2. hash
3. query auth_codes เช็คว่า => มีจริงไหม ,หมดอายุไหม ,ใช้ไปแล้วหรือยัง
4. หา user
5. mark code ว่าใช้แล้ว
6. set session/cookie ของเว็บลูก
7. ส่ง user กลับ

<!-- Web SDK / UniversalLogin -->

UniversalLogin.tsx
ใช้กับ React / Next เท่านั้น
หน้าที่:
-render ปุ่ม / modal
-ให้ user เลือก provider
-สร้าง URL ไป auth center
-redirect user ไป login flow

sso-login.js
Web SDK แบบ Web Component ใช้งานได้ข้ามโปรเจกต์ / ข้ามภาษา
หน้าที่เหมือน UniversalLogin.tsx
