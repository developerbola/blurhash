import { useState, useRef, useCallback } from "react";
import { encode, decode } from "blurhash";

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

/**
 * Pick componentX/componentY so the BlurHash grid follows the image's
 * own aspect ratio instead of always being square. BlurHash allows
 * 1-9 components per axis, so we scale a base resolution by the
 * aspect ratio and clamp.
 */
function getComponentsForAspectRatio(width, height) {
  const aspect = width / height;
  const base = 4;
  let x = base;
  let y = base;

  if (aspect > 1) {
    x = clamp(Math.round(base * aspect), 3, 9);
    y = clamp(base, 3, 9);
  } else {
    y = clamp(Math.round(base / aspect), 3, 9);
    x = clamp(base, 3, 9);
  }

  return { componentX: x, componentY: y };
}

export default function App() {
  const [imageUrl, setImageUrl] = useState(null);
  const [hash, setHash] = useState("");
  const [dimensions, setDimensions] = useState(null);
  const [components, setComponents] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const previewCanvasRef = useRef(null);

  const drawPreview = (hashValue, width, height) => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !hashValue) return;

    const maxSide = 128;
    const scale = Math.min(1, maxSide / Math.max(width, height));
    const renderW = Math.max(8, Math.round(width * scale));
    const renderH = Math.max(8, Math.round(height * scale));

    canvas.width = renderW;
    canvas.height = renderH;

    const pixels = decode(hashValue, renderW, renderH);
    const ctx = canvas.getContext("2d");
    const imageData = ctx.createImageData(renderW, renderH);
    imageData.data.set(pixels);
    ctx.putImageData(imageData, 0, 0);
  };

  const handleFile = useCallback((file) => {
    if (!file || !file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    setError("");
    setCopied(false);
    setIsProcessing(true);

    const url = URL.createObjectURL(file);
    setImageUrl(url);

    const img = new Image();
    img.onload = () => {
      const { width, height } = img;
      setDimensions({ width, height });

      const maxSide = 64;
      const scale = Math.min(1, maxSide / Math.max(width, height));
      const sampleW = Math.max(1, Math.round(width * scale));
      const sampleH = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = sampleW;
      canvas.height = sampleH;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, sampleW, sampleH);

      const imageData = ctx.getImageData(0, 0, sampleW, sampleH);

      const { componentX, componentY } = getComponentsForAspectRatio(
        width,
        height
      );
      setComponents({ componentX, componentY });

      const generatedHash = encode(
        imageData.data,
        sampleW,
        sampleH,
        componentX,
        componentY
      );
      setHash(generatedHash);
      setIsProcessing(false);

      requestAnimationFrame(() => drawPreview(generatedHash, width, height));
    };
    img.onerror = () => {
      setError("Could not load that image.");
      setIsProcessing(false);
    };
    img.src = url;
  }, []);

  const onInputChange = (e) => handleFile(e.target.files?.[0]);
  const onDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    handleFile(e.dataTransfer.files?.[0]);
  };

  const copyHash = async () => {
    if (!hash) return;
    await navigator.clipboard.writeText(hash);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const aspectRatioStyle = dimensions
    ? { aspectRatio: `${dimensions.width} / ${dimensions.height}` }
    : undefined;

  return (
    <main className="page">
      {/* Ambient blurred orbs — the page's own "blurhash" before you upload one */}

      <div className="content">
        <div className="wrapper">
          {/* Header */}
          <div className="header">
            <h1 className="title">BlurHash generator</h1>
            <p className="subtitle">
              The component grid follows the image's own aspect ratio — wide
              images resolve more horizontal detail, tall ones more
              vertical.
            </p>
          </div>

          {/* Frosted card */}
          <div className="card">
            {/* Dropzone */}
            <label
              onDrop={onDrop}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              className={`dropzone ${isDragging ? "dropzone-active" : ""}`}
            >
              <input
                type="file"
                accept="image/*"
                onChange={onInputChange}
                className="hidden-input"
              />
              <div className="icon-circle">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  className="icon"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 7.5 12 3m0 0L7.5 7.5M12 3v13.5"
                  />
                </svg>
              </div>
              <span className="dropzone-text">
                <span className="dropzone-text-strong">Click to upload</span>{" "}
                or drag an image here
              </span>
            </label>

            {error && <p className="error">{error}</p>}

            {/* Comparison */}
            {imageUrl && (
              <div className="compare-grid">
                <div>
                  <p className="panel-label">Original</p>
                  <div style={aspectRatioStyle} className="panel-frame">
                    <img
                      src={imageUrl}
                      alt="Original upload"
                      className="panel-media"
                    />
                  </div>
                </div>

                <div>
                  <p className="panel-label">BlurHash</p>
                  <div style={aspectRatioStyle} className="panel-frame">
                    <canvas ref={previewCanvasRef} className="panel-media" />
                  </div>
                </div>
              </div>
            )}

            {isProcessing && (
              <p className="status">
                <span className="status-dot" />
                Encoding…
              </p>
            )}

            {/* Result */}
            {hash && !isProcessing && (
              <div className="result">
                <div className="result-row">
                  <code className="hash-text">{hash}</code>
                  <button onClick={copyHash} className="copy-btn">
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                {(dimensions || components) && (
                  <p className="meta">
                    {dimensions &&
                      `${dimensions.width}×${dimensions.height}px · aspect ${(
                        dimensions.width / dimensions.height
                      ).toFixed(2)}`}
                    {components &&
                      ` · grid ${components.componentX}×${components.componentY}`}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}