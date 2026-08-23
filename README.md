# [POC] PostMessage Bridge – A Safe Cross-Origin RPC Layer Between a Parent (Top) Window and an Iframe

## Table of Contents

- [The Problem](#the-problem)
- [What the Demo Shows](#what-the-demo-shows)
- [Bridge Initialization](#bridge-initialization)
  - [Parent Window](#parent-window)
  - [Iframe](#iframe)
- [Getting Started](#getting-started)
   - [Prerequisites](#prerequisites)
   - [1. Install Dependencies](#1-install-dependencies)
   - [2. Start Both Servers](#2-start-both-servers)
   - [3. Open the Demo](#3-open-the-demo)
   - [Reading the Console Output](#reading-the-console-output)
   - [Exploring the Failure Cases Directly](#exploring-the-failure-cases-directly)
- [Notes](#notes)

## The Problem

A parent page and an iframe on different origins cannot call each other's functions directly because the browser's same-origin policy blocks them. The standard way for them to communicate is `window.postMessage()`. It is a simple, event-driven API for exchanging data. Unfortunately, it does not give you:

- A way to know a message actually came from the frame you think it did, and not from some other frame, worker, or malicious script sharing the page.
- A way to call a method and get its return value back, the way a normal function call works.
- Any agreement between the two sides about which methods even exist to call.

This repository is a small, self-contained proof of concept for a **bridge** that turns raw `postMessage` into something closer to a real API: with basic authentication checks, contract-based, and able to return values asynchronously in both directions. The implementation focuses on the core idea and can be made more secure with additional hardening before production use.

## What the Demo Shows

- A parent page running on `127.0.0.1:5555` communicating with an iframe on `127.0.0.1:8888` – two different origins to show real cross-origin behavior.
- A three-step handshake between the parent window and a specific iframe. It establishes a connection and assigns a connection ID so both sides can communicate through the bridge.
- Contract-based method calls: each side declares the methods it exposes and the methods it expects to call.
- Every incoming message is checked against the expected origin and connection ID. Anything that doesn't match is rejected.
- A successful round trip in which the iframe calls a method from the parent, which calls a method in the iframe, receives the result `42`, logs it, and returns `"success"` to the iframe. This shows how the bridge API works in both directions, like regular async functions.
- Failure cases involving unsupported contracts (both rejected safely):
  1. an iframe loaded as a top-level page;
  2. an iframe declares an incorrect parent origin.

## Bridge Initialization

The bridge is initialized on both sides of the connection. Each side declares
the methods it exposes and the methods it expects to call. Methods are defined
before the bridge is initialized and can be called later like regular
asynchronous functions.

### Parent Window

In the parent window, define the methods it exposes first. Then pass the target iframe element and an optional connection ID to `Bridge`. The parent exposes two methods, `getCode` and `getStatus`, and expects the iframe to provide `doubleValue`:

```js
const getCode = () => document.querySelector('#code').value; // e.g. "777"
const getStatus = () => 'ready';

const bridge = new Bridge({
  iframeElement: document.querySelector('iframe'),
  connectionId: 'bridge',
  contract: {
    exposes: { getCode, getStatus },
    expects: ['doubleValue'],
  },
});

// Call the iframe method later from any async function in the parent window.
const result = await bridge.doubleValue(21);
console.log(result); // 42
```

### Iframe

Inside the iframe, define its method first, then pass the expected origin of
the parent window. The iframe exposes `doubleValue` and expects `getCode` and
`getStatus`:

```js
const doubleValue = (value) => value * 2;

const bridge = new Bridge({
  parentOrigin: 'http://127.0.0.1:5555',
  contract: {
    exposes: { doubleValue },
    expects: ['getCode', 'getStatus'],
  },
});

// Call a parent method later from any async function in the iframe.
const code = await bridge.getCode();
console.log(code); // value from the parent input: "777"
```

## Getting Started

### Prerequisites

- Node.js (20+) and npm

### 1. Install Dependencies

```bash
npm install
```

### 2. Start Both Servers

Run each command in a separate terminal:

```bash
npm run localhost-5555
```

```bash
npm run localhost-8888
```

Two servers are required specifically because the demo relies on the two pages being on different origins to show correctly the cross-origin case.

### 3. Open the Demo

Open [http://127.0.0.1:5555/](http://127.0.0.1:5555/) in the browser. Open DevTools, and watch the Console. Reload the page to see the handshake happen again from scratch.

Enter a value in the code field input and click **Get code from top** in the large iframe to test a method call from the iframe to the parent page.

### Reading the Console Output

Connection IDs and timings vary run to run; this is a representative trace of what you'll see:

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

### Exploring the Failure Cases Directly

The following URLs expose individual parts of the demo:

- [http://127.0.0.1:5555/iframe.html](http://127.0.0.1:5555/iframe.html) – the iframe page opened directly, with the origin the bridge expects.
- [http://127.0.0.1:8888/iframe.html](http://127.0.0.1:8888/iframe.html) – the same page, but on the "wrong" origin.
- [http://127.0.0.1:8888/](http://127.0.0.1:8888/) – the parent page initialized with an origin mismatch.

## Notes

This is a proof of concept for exploring the `postMessage` communication pattern, not a production-ready security library. The bridge includes basic origin, connection ID, and contract checks, but there are further ways to make it more secure. Before using anything like this in production, consider stricter message validation, error handling and timeouts for pending calls, structured logging, and frame matching when a page contains more than one iframe.
