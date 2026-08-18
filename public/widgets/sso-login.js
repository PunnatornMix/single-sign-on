class SSOLogin extends HTMLElement {
  connectedCallback() {
    const authBaseUrl = this.getAttribute("auth-base-url") || "";
    const appKey = this.getAttribute("app-key") || "";
    const returnTo = this.getAttribute("return-to") || "/";
    const providersAttr =
      this.getAttribute("providers") || "google,facebook,line";
    const title = this.getAttribute("title") || "Sign in";

    const providers = providersAttr
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    if (!authBaseUrl || !appKey) {
      this.innerHTML = `<div style="color:red;">sso-login: missing auth-base-url or app-key</div>`;
      return;
    }

    const wrapper = document.createElement("div");
    wrapper.style.display = "flex";
    wrapper.style.flexDirection = "column";
    wrapper.style.gap = "12px";
    wrapper.style.maxWidth = "320px";
    wrapper.style.fontFamily = "Arial, sans-serif";

    const heading = document.createElement("div");
    heading.textContent = title;
    heading.style.fontWeight = "bold";
    heading.style.fontSize = "20px";
    wrapper.appendChild(heading);

    providers.forEach((provider) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = `Continue with ${provider}`;
      button.style.padding = "12px 16px";
      button.style.borderRadius = "10px";
      button.style.border = "1px solid #ccc";
      button.style.background = "#fff";
      button.style.cursor = "pointer";
      button.style.fontSize = "14px";

      button.addEventListener("click", () => {
        const url = new URL(
          `${authBaseUrl.replace(/\/$/, "")}/auth/login/${provider}`,
        );
        url.searchParams.set("app_key", appKey);
        url.searchParams.set("return_to", returnTo);
        window.location.href = url.toString();
      });

      wrapper.appendChild(button);
    });

    this.innerHTML = "";
    this.appendChild(wrapper);
  }
}

if (!customElements.get("sso-login")) {
  customElements.define("sso-login", SSOLogin);
}
