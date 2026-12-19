# Contributing

Bug reports and ideas are welcome as issues. For code:

1. Fork the repository and create a branch.
2. Run `npm ci`, then `npx playwright install chromium` for the browser tests.
3. Make your change, with a test if it changes behaviour.
4. Run `npm run format`, `npm run check` and `npm test`.
5. Open a pull request. CI must pass and the owner reviews every change before it is merged.

Please keep the game free of runtime dependencies, trackers and requests to other sites. It is for young children.
