# POC: iFrame PostMessage API Bridge

This project demonstrates a lightweight API bridge between a parent window and an iframe using the browser's `window.postMessage` API. It establishes a handshake, validates message origins, negotiates an API contract, and supports calling asynchronous methods in either direction.

## What the demo shows

- A parent page running on `127.0.0.1:5555` communicating with an iframe on `127.0.0.1:8888`.
- A three-step handshake that establishes a connection and assigns a connection ID.
- Contract-based method calls: each side declares the methods it provides and the methods it expects to call.
- Origin and connection ID checks that reject unexpected messages.
- A successful round trip in which the parent calls the iframe and receives the result `42`.
- Failure cases involving unsupported contracts, an iframe loaded as a top-level page, and an incorrect parent origin.

## Getting started

### Prerequisites

- Node.js and npm

### 1. Install dependencies

```bash
npm install
```

### 2. Start both development servers

Run each command in a separate terminal:

```bash
npm run localhost-5555
```

```bash
npm run localhost-8888
```

The two servers are required because the demo intentionally uses different origins to demonstrate cross-origin communication.

### 3. Open the demo

Open [http://127.0.0.1:5555/](http://127.0.0.1:5555/) in Chrome. Open DevTools and switch to the Console to inspect the bridge handshake and method calls. Reload the page to observe the initialization sequence again.

Enter a value in the code field and click **Get code from top** in the large iframe to test a method call from the iframe to the parent page.

### Relevant console output

The browser adds the source file and line number to each entry. Connection IDs and timings vary between runs, so the following is a shortened example of the relevant messages:

```text
[Bridge] [INFO] [FRAME] [INIT] Trying to establish connection with parent window (handshake 1)
[Bridge] [INFO] [TOP] [INIT] Establishing connection to iframe (bridge, handshake 2)
[Bridge] [INFO] [FRAME] [INIT] Establishing connection to parent (bridge, handshake 3)
[Bridge] [INFO] [TOP] [INIT] Connection established (bridge)

[DEMO] (1) Action called in the main window.
[Bridge] [INFO] [FRAME] Received call for method: doActionInFrame with args: []
[DEMO] (2) Action performed in the iframe.
[DEMO] (3) Result from iFrame: 42
[DEMO] (4) Result from top window: success
[DEMO] 4-step communication took: 40.2 ms

[Bridge] [INFO] [TOP] Received call for method: getCode with args: []
[Bridge] [INFO] [FRAME] Received message: { type: 'bridge-call-result', method: 'getCode', result: 'sample-code', ... }
```

The bridge rejects messages from unexpected origins or connections and logs a warning, for example:

```text
[Bridge] [WARN] [TOP] [INIT] Received initialization message from unexpected origin: http://127.0.0.1:8888, expected: http://127.0.0.1:5555
[Bridge] [WARN] [TOP] Received message with unexpected connectionId: 1vkqoyl6wib, expected: bridge
```

## Additional scenarios

The following URLs expose individual parts of the demo:

- [http://127.0.0.1:5555/iframe.html](http://127.0.0.1:5555/iframe.html) – opens the iframe page directly with the expected parent origin.
- [http://127.0.0.1:8888/iframe.html](http://127.0.0.1:8888/iframe.html) – opens the iframe page directly on the other origin.
- [http://127.0.0.1:8888/](http://127.0.0.1:8888/) – demonstrates initialization with an incorrect parent origin.

## Project structure

```text
public/
├── bridge-poc.js  # Bridge implementation
├── iframe.html    # Iframe-side bridge setup and API calls
└── index.html     # Parent page, iframes, and demo contract
```

## Notes

This is a proof of concept for exploring the `postMessage` communication pattern. The bridge should be hardened further before being used in production, including stronger message validation, error handling, and timeouts.
