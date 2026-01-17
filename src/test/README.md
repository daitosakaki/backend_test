test/
├── setup.ts                    # Global test setup (MongoDB Memory Server)
├── helpers/
│   ├── index.ts
│   ├── db.ts                   # Database test utilities
│   ├── auth.ts                 # JWT/auth test helpers
│   └── factories/
│       ├── index.ts
│       ├── user.factory.ts     # User test data generation
│       ├── post.factory.ts     # Post test data generation
│       └── message.factory.ts  # Message/conversation test data
├── modules/                    # Unit tests
│   ├── auth.test.ts           # Authentication tests
│   ├── users.test.ts          # User management tests
│   ├── posts.test.ts          # Post/feed tests
│   ├── messaging.test.ts      # Chat/conversation tests
│   ├── notifications.test.ts  # Notification tests
│   ├── admin.test.ts          # Admin panel tests
│   ├── listings.test.ts       # Marketplace tests
│   └── dating.test.ts         # Dating module tests
├── integration/                # E2E flow tests
│   ├── auth-flow.test.ts      # Registration/login flow
│   ├── post-flow.test.ts      # Post creation/interaction flow
│   └── chat-flow.test.ts      # Messaging flow
└── vitest.config.ts           # Vitest configuration

npm test              # Watch mode
npm run test:run      # Tek seferlik
npm run test:coverage # Coverage raporu