codexPlus.extension((ctx) => {
  let generation = 0;
  let videoElement = null;
  let videoUrl = null;
  let loadedPath = "";

  const style = document.createElement("style");
  style.id = "codex-plus-ext-codex-video-background-style";
  style.setAttribute("data-codex-plus-ext", "codex-video-background");
  style.textContent = `
    main[data-app-shell-main-surface],
    main[data-codex-history-swipe-page],
    [data-app-shell-main-content-layout="thread-edge-scroll"],
    [data-request-input-activity-root],
    div[aria-label="对话"][data-app-action-timeline-scroll],
    div[data-thread-scroll-footer] {
      background: transparent !important;
      background-color: transparent !important;
    }
    [data-user-message-bubble="true"] {
      background-color: rgba(18, 20, 20, 0.3) !important;
      backdrop-filter: blur(5px);
    }
  `;
  document.head.append(style);

  const workspace = () => document.querySelector('div[data-app-shell-workspace="true"]');
  const activeConversation = () => document.querySelector('div[data-app-shell-active-page="true"] main[data-app-shell-main-surface]');

  const mountVideo = () => {
    if (!videoElement) return;
    const root = workspace();
    const conversation = activeConversation();
    if (!root || !conversation) {
      videoElement.style.visibility = "hidden";
      return;
    }

    const backing = root.querySelector(':scope > [data-app-shell-surface-backing="true"]');
    const before = backing ? backing.nextSibling : root.firstChild;
    if (videoElement.parentElement !== root || videoElement.previousElementSibling !== backing) {
      root.insertBefore(videoElement, before);
    }

    const rootRect = root.getBoundingClientRect();
    const mainRect = conversation.getBoundingClientRect();
    if (mainRect.width <= 0 || mainRect.height <= 0) {
      videoElement.style.visibility = "hidden";
      return;
    }
    videoElement.style.left = mainRect.left - rootRect.left + "px";
    videoElement.style.top = mainRect.top - rootRect.top + "px";
    videoElement.style.width = mainRect.width + "px";
    videoElement.style.height = mainRect.height + "px";
    videoElement.style.visibility = "visible";
  };

  const report = (error) => {
    ctx.toast("视频背景加载失败：" + String(error?.message || error), { type: "error" });
  };

  const releaseVideo = () => {
    if (videoElement) {
      videoElement.pause();
      videoElement.remove();
      videoElement = null;
    }
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
      videoUrl = null;
    }
    loadedPath = "";
  };

  const applyStyle = (element, config) => {
    const fitModes = { cover: "cover", contain: "contain", fill: "fill", none: "none" };
    element.style.objectFit = fitModes[config.fitMode] || "cover";
    element.style.opacity = String(Math.max(1, Math.min(100, Number(config.opacity) || 24)) / 100);
    element.loop = config.loop !== false;
  };

  const apply = async (config = ctx.config) => {
    const path = String(config.videoPath || "");
    if (!path) {
      generation += 1;
      releaseVideo();
      return;
    }

    if (videoElement && loadedPath === path) {
      applyStyle(videoElement, config);
      mountVideo();
      return;
    }

    const current = ++generation;
    try {
      const media = await ctx.backend.call("loadVideo", path);
      if (current !== generation || ctx.disposed) return;

      const binary = atob(media.data);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const nextUrl = URL.createObjectURL(new Blob([bytes], { type: media.mimeType }));
      const nextVideo = document.createElement("video");
      nextVideo.setAttribute("data-codex-plus-ext", "codex-video-background");
      nextVideo.muted = true;
      nextVideo.loop = config.loop !== false;
      nextVideo.playsInline = true;
      nextVideo.autoplay = true;
      nextVideo.preload = "auto";
      nextVideo.style.cssText = "position:absolute;pointer-events:none;z-index:0;visibility:hidden";
      applyStyle(nextVideo, config);
      nextVideo.src = nextUrl;

      await new Promise((resolve, reject) => {
        nextVideo.addEventListener("loadeddata", resolve, { once: true });
        nextVideo.addEventListener("error", () => reject(new Error("浏览器无法解码该视频")), { once: true });
        nextVideo.load();
      });

      if (current !== generation || ctx.disposed) {
        URL.revokeObjectURL(nextUrl);
        return;
      }

      const oldVideo = videoElement;
      const oldUrl = videoUrl;
      videoElement = nextVideo;
      videoUrl = nextUrl;
      loadedPath = path;
      mountVideo();
      nextVideo.style.visibility = "visible";
      nextVideo.play().catch(report);
      if (oldVideo) {
        oldVideo.pause();
        oldVideo.remove();
      }
      if (oldUrl) URL.revokeObjectURL(oldUrl);
    } catch (error) {
      if (current === generation) report(error);
    }
  };

  ctx.effect(() => {
    const stopScanning = ctx.onScan(mountVideo, { phase: "light" });
    const onReady = () => { void apply(); };
    if (document.readyState === "loading") {
      ctx.listen(document, "DOMContentLoaded", onReady, { once: true });
    } else {
      onReady();
    }
    return () => {
      generation += 1;
      stopScanning();
      releaseVideo();
      style.remove();
    };
  });

  ctx.onConfigUpdate((next) => {
    void apply(next);
    return true;
  });
});
