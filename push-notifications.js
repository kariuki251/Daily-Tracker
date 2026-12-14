
(() => {
  "use strict";

  const VAPID_PUBLIC_KEY =
    "BFb9ZP6accESAu241r3dY_RWUF7IkmzwYesDkcOUVXj4FxxzSrFJawU_bI7CvcmdULTm0GxL-4ocaUfEYrXUmUg";

  function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding)
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const rawData = atob(base64);
    const output = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; i++) {
      output[i] = rawData.charCodeAt(i);
    }

    return output;
  }

  function showMessage(message) {
    let notice = document.getElementById("dailyTrackPushNotice");

    if (!notice) {
      notice = document.createElement("div");
      notice.id = "dailyTrackPushNotice";

      Object.assign(notice.style, {
        position: "fixed",
        bottom: "90px",
        right: "20px",
        zIndex: "10000",
        maxWidth: "320px",
        padding: "13px 18px",
        borderRadius: "10px",
        background: "#17152f",
        color: "#ffffff",
        boxShadow: "0 5px 20px rgba(0,0,0,0.25)",
        fontSize: "14px"
      });

      document.body.appendChild(notice);
    }

    notice.textContent = message;

    setTimeout(() => notice.remove(), 5000);
  }

  function createEnableButton() {
    if (document.getElementById("dailyTrackEnablePush")) return;

    const button = document.createElement("button");
    button.id = "dailyTrackEnablePush";
    button.type = "button";
    button.textContent = "Enable routine reminders";

    Object.assign(button.style, {
      position: "fixed",
      right: "20px",
      top: "20px",
      zIndex: "9999",
      padding: "13px 18px",
      border: "none",
      borderRadius: "10px",
      background: "#635bdb",
      color: "#ffffff",
      fontSize: "14px",
      fontWeight: "600",
      cursor: "pointer",
      boxShadow: "0 4px 15px rgba(0,0,0,0.2)"
    });

    button.addEventListener("click", enablePushNotifications);
    document.body.appendChild(button);
  }

  async function enablePushNotifications() {
    const button = document.getElementById("dailyTrackEnablePush");

    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        showMessage("Push notifications are not supported by this browser.");
        return;
      }

      if (!("Notification" in window)) {
        showMessage("This browser does not support notifications.");
        return;
      }

      if (button) {
        button.disabled = true;
        button.textContent = "Connecting...";
      }

      await window.dailyTrackReady;

      const supabase = window.dailyTrackSupabase;

      if (!supabase) {
        throw new Error("DailyTrack could not connect to Supabase.");
      }

      const {
        data: { session },
        error: sessionError
      } = await supabase.auth.getSession();

      if (sessionError || !session) {
        throw new Error("Please log in before enabling reminders.");
      }

      const permission = await Notification.requestPermission();

      if (permission !== "granted") {
        throw new Error("Notification permission was not granted.");
      }

      const registration = await navigator.serviceWorker.register(
        "./service-worker.js"
      );

      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();

      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
        });
      }

      const {
        data,
        error
      } = await supabase.functions.invoke(
        "save-push-subscription",
        {
          body: {
            subscription: subscription.toJSON(),
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
          }
        }
      );

      if (error) {
        throw error;
      }

      if (!data || data.success !== true) {
        throw new Error("Supabase did not confirm device registration.");
      }

      if (button) {
        button.textContent = "Reminders enabled";
        button.disabled = true;
        button.style.background = "#218838";
      }

      showMessage("This device is registered for DailyTrack push notifications.");

      console.log("DailyTrack push subscription saved successfully.");

    } catch (error) {
      console.error("DailyTrack push setup failed:", error);

      if (button) {
        button.disabled = false;
        button.textContent = "Enable routine reminders";
      }

      showMessage(error.message || "Could not enable notifications.");
    }
  }

  async function initialisePushButton() {
    try {
      if (window.dailyTrackReady) {
        await window.dailyTrackReady;
      }

      const supabase = window.dailyTrackSupabase;

      if (!supabase) return;

      const {
        data: { session }
      } = await supabase.auth.getSession();

      if (session) {
        createEnableButton();
      }
    } catch (error) {
      console.error("DailyTrack notification setup:", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialisePushButton);
  } else {
    initialisePushButton();
  }

  // Show the button after a user logs in without requiring a page reload.
  document.addEventListener("dailytrack-user-ready", initialisePushButton);

})();
