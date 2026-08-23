const warning = (isIframe, ...args) => {
  console.warn(`[Bridge] [WARN] ${isIframe ? '[FRAME]' : '[TOP]'}`, ...args);
};

const info = (isIframe, ...args) => {
  console.info(`[Bridge] [INFO] ${isIframe ? '[FRAME]' : '[TOP]'}`, ...args);
}

const uid = () => Math.random().toString(36).substring(2, 15);

class Bridge {
  isIframe;
  isReady = false;
  iframe;
  contract;
  verifiedMethods = new Set();

  constructor(options = {}) {
    this.isIframe = Boolean(options.parentOrigin);

    // iframe specific checks
    if (this.isIframe && window.self === window.top) {
      throw new Error('Expected window to be the content of iFrame.');
    }
    if (!this.isIframe && (!options.iframeElement || !(options.iframeElement instanceof HTMLIFrameElement))) {
      throw new Error('iframeElement (HTMLIFrameElement) must be provided when not in an iframe.');
    }
    if (!this.isIframe && !(options.iframeElement instanceof HTMLIFrameElement)) {
      throw new Error('iframeElement must be an instance of HTMLIFrameElement.');
    }
    if (this.isIframe && !options.parentOrigin && typeof options.parentOrigin !== 'string') {
      throw new Error('parentOrigin (string) must be provided when in an iframe.');
    }

    // contract validation
    if (options.contract && typeof options.contract !== 'object') {
      throw new Error('Contract must be an object.');
    }

    // properties
    this.iframe = options.iframeElement || null;
    this.contract = options.contract || {};

    for (const method of this.contract.expects || []) {
      info(this.isIframe, `Setting up expected method: ${method}`);
      this[method] = async (...args) => {
        await this.ready();

        if (!this.verifiedMethods.has(method)) {
          warning(this.isIframe, `Method ${method} is not verified for the connection: ${this.connectionId}`);
          return null;
        }

        const callUID = uid();
        this.sendMessage({ type: 'bridge-call', method, args, callUID });
        return new Promise(async (resolve) => {
          let resolved = false;

          const handleResponse = (event) => {
            if (event.origin !== this.recipientOrigin || event.data.connectionId !== this.connectionId || event.data.callUID !== callUID || event.data.type !== 'bridge-call-result' || event.data.method !== method) {
              return;
            }

            window.removeEventListener('message', handleResponse);
            resolve(event.data.result);
            resolved = true;
          };
          window.addEventListener('message', handleResponse, false);

          await new Promise((resolve) => setTimeout(resolve, 5000));
          if (resolved) {
            return;
          }
          window.removeEventListener('message', handleResponse);
          warning(this.isIframe, `Timeout waiting for response for method: ${method}`);
          resolve(null);
        });
      };
    }

    this.origin = window.location.origin;

    // event listener for messages from the other side of the bridge
    window.addEventListener('message', this.handleInit, false);

    if (this.isIframe) {
      this.recipientOrigin = options.parentOrigin;
      this.recipientWindow = window.parent;

      // (1) iframe notifies parent when ready to establish connection
      info(this.isIframe, `[INIT] Trying to establish connection with parent window (handshake 1)`);
      this.sendMessage({ type: 'bridge-iframe-ready' });
    } else {
      this.recipientOrigin = this.iframe?.src ? new URL(this.iframe.src).origin : null;
      this.recipientWindow = this.iframe?.contentWindow || null;
      if (!this.recipientOrigin || !this.recipientWindow) {
        throw new Error('iframe src must be set to a valid URL.');
      }

      this.connectionId = options.connectionId || uid();
    }
  }

  async ready() {
    while (true) {
      if (this.isReady) {
        return;
      }
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  }

  // send a message to the other side of the bridge
  sendMessage(message) {
    const messageUID = uid();
    message.messageUID = messageUID; // needed or not?
    message.connectionId = this.connectionId || null;
    this.recipientWindow.postMessage(message, this.recipientOrigin);
  }

  // handle incoming messages from the other side of the bridge
  handleInit = (event) => {
    if (event.origin !== this.recipientOrigin) {
      warning(this.isIframe, `[INIT] Received initialization message from unexpected origin: ${event.origin}, expected: ${this.recipientOrigin}`);
      return;
    }

    // (2) parent handles methods
    if (!this.isIframe && event.data.type === 'bridge-iframe-ready') {
      info(this.isIframe, `[INIT] Establishing connection to iframe (${this.connectionId}, handshake 2)`);

      // Try to establish connection with specific iframe from top window
      const contract = { expects: this.contract.expects || [], exposes: Object.keys(this.contract.exposes || {}) };
      this.sendMessage({ type: 'bridge-parent-ready', connectionId: this.connectionId, contract }); // sends message to a specific iframe
    } else if (this.isIframe && event.data.type === 'bridge-parent-ready') {
      // setup connection ID for future communications
      this.connectionId = event.data.connectionId;

      info(this.isIframe, `[INIT] Establishing connection to parent (${this.connectionId}, handshake 3)`);

      // Verify contract
      for (const expectedMethod of this.contract.expects || []) {
        if (event.data.contract?.exposes?.includes(expectedMethod)) {
          this.verifiedMethods.add(expectedMethod);
        }
      }

      // Establish connection with the frame (notify frame that connection is established)
      const contract = { expects: this.contract.expects || [], exposes: Object.keys(this.contract.exposes || {}) };
      this.sendMessage({ type: 'bridge-ready', connectionId: this.connectionId, contract });

      window.removeEventListener('message', this.handleInit);
      window.addEventListener('message', this.handleMessage, false);
      this.isReady = true;
    } else if (!this.isIframe && event.data.type === 'bridge-ready' && event.data.connectionId === this.connectionId) {
      info(this.isIframe, `[INIT] Connection established (${this.connectionId})`);

      // Verify contract
      for (const expectedMethod of this.contract.expects || []) {
        if (event.data.contract?.exposes?.includes(expectedMethod)) {
          this.verifiedMethods.add(expectedMethod);
        }
      }

      window.removeEventListener('message', this.handleInit);
      window.addEventListener('message', this.handleMessage, false);
      this.isReady = true;
    }
  };

  // handle incoming messages after the bridge is established
  handleMessage = async (event) => {
    if (event.origin !== this.recipientOrigin) {
      warning(this.isIframe, `Received message from unexpected origin: ${event.origin}, expected: ${this.recipientOrigin}`);
      return;
    }
    if (event.data.connectionId !== this.connectionId) {
      warning(this.isIframe, `Received message with unexpected connectionId: ${event.data.connectionId}, expected: ${this.connectionId}`);
      return;
    }

    info(this.isIframe, 'Received message:', event.data);

    // handle method calls from the other side of the bridge
    if (event.data.type === 'bridge-call') {
      const { method, args } = event.data;
      info(this.isIframe, `Received call for method: ${method} with args:`, args);

      if (this.contract.exposes && typeof this.contract.exposes[method] === 'function') {
        const callUID = event.data.callUID;
        const result = await this.contract.exposes[method](...args);
        this.sendMessage({ type: 'bridge-call-result', callUID, method, result });
      } else {
        warning(this.isIframe, `Received call for unrecognized method: ${method}`);
      }
    }
  };
}
