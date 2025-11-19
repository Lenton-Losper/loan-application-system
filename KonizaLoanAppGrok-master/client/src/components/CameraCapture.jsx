import React, { useRef, useState, useEffect } from 'react';

const CameraCapture = ({ onPhotoCapture, buttonText = "Take Photo" }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [capturedImage, setCapturedImage] = useState(null);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState("idle"); // idle, loading, active, error

  // Simplified camera open function
  const openCamera = () => {
    setError(null);
    setStatus("loading");
    // Ensure the video element is rendered so the ref is available.
    // Set isCameraOpen early so JSX renders the <video> and the ref is attached.
    setIsCameraOpen(true);

    // Check basic API availability
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError("Your browser doesn't support camera access");
      setStatus("error");
      setIsCameraOpen(false);
      return;
    }

    // Stop any existing stream on the video element
    if (videoRef.current && videoRef.current.srcObject) {
      try {
        videoRef.current.srcObject.getTracks().forEach(t => t.stop());
      } catch (e) {
        console.warn('Error stopping previous tracks', e);
      }
      videoRef.current.srcObject = null;
    }

    navigator.mediaDevices.getUserMedia({ video: true })
      .then(stream => {
        // Attach stream to the video element; retry briefly if ref isn't set yet
        const attach = () => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.onloadedmetadata = () => {
              videoRef.current.play()
                .then(() => {
                  console.log('Camera started successfully');
                  setStatus('active');
                  setError(null);
                })
                .catch(playError => {
                  console.error('Error playing video:', playError);
                  setError('Camera connected but unable to display. Please check your browser permissions.');
                  setStatus('error');
                });
            };
          } else {
            // If ref isn't yet attached to DOM, try again shortly
            setTimeout(attach, 50);
          }
        };

        attach();
      })
      .catch(err => {
        console.error('Camera access error:', err);
        if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
          setError('Camera access denied. Please allow camera permissions in your browser settings.');
        } else if (err && err.name === 'NotFoundError') {
          setError('No camera found. Please connect a camera and try again.');
        } else {
          setError(`Camera error: ${err && err.message ? err.message : 'Unknown error'}`);
        }
        setStatus('error');
        setIsCameraOpen(false);
      });
  };

  // Simple close camera function
  const closeCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = videoRef.current.srcObject.getTracks();
      tracks.forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setIsCameraOpen(false);
    setStatus("idle");
  };

  // Capture photo with basic approach
  const capturePhoto = () => {
    try {
      if (!videoRef.current || !canvasRef.current) {
        setError("Camera not properly initialized");
        return;
      }

      const video = videoRef.current;
      const canvas = canvasRef.current;
      
      // Use standard dimensions
      canvas.width = 320;
      canvas.height = 240;
      
      // Draw the video frame to canvas
      const context = canvas.getContext('2d');
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      
      // Get the data URL representing the image
      const imageDataUrl = canvas.toDataURL('image/jpeg', 0.9);
      setCapturedImage(imageDataUrl);
      // Immediately close the camera so the live preview stops right away
      closeCamera();

      // Convert to File object using the simplest approach (async)
      canvas.toBlob(blob => {
        if (blob) {
          const file = new File([blob], "client-photo.jpg", { type: "image/jpeg" });
          onPhotoCapture(file, imageDataUrl);
        } else {
          throw new Error("Failed to create image blob");
        }
      }, 'image/jpeg', 0.9);
    } catch (err) {
      console.error("Error capturing photo:", err);
      setError(`Failed to capture photo: ${err.message || 'Unknown error'}`);
    }
  };

  // Ensure tracks are stopped if component unmounts while camera is open
  useEffect(() => {
    return () => {
      try {
        if (videoRef.current && videoRef.current.srcObject) {
          videoRef.current.srcObject.getTracks().forEach(t => t.stop());
          videoRef.current.srcObject = null;
        }
      } catch {}
    };
  }, []);

  const retryCamera = () => {
    setError(null);
    setTimeout(() => openCamera(), 100);
  };

  const retakePhoto = () => {
    setCapturedImage(null);
    openCamera();
  };

  // Render UI based on current state
  return (
    <div className="bg-white p-4 rounded-lg border border-gray-200">
      <div className="mb-3">
        <h3 className="text-lg font-medium text-gray-800">Client Photo</h3>
        <p className="text-sm text-gray-600">Take a clear photo of yourself for verification holding your ID card</p>
      </div>
      
      {/* Status indicator */}
      {status === "loading" && (
        <div className="text-center mb-3">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
            <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            Initializing Camera...
          </span>
        </div>
      )}

      {status === "active" && (
        <div className="text-center mb-3">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
            <span className="w-2 h-2 mr-1.5 bg-green-500 rounded-full animate-pulse"></span>
            Camera Active
          </span>
        </div>
      )}
      
      {/* Error message */}
      {error && (
        <div className="mb-3 p-3 bg-red-50 text-red-700 rounded-lg border border-red-200">
          <p className="mb-2">{error}</p>
          <button
            onClick={(e) => {
              e.preventDefault();
              retryCamera();
            }}
            type="button"
            className="px-3 py-1 bg-red-600 text-white text-sm rounded hover:bg-red-700"
          >
            Retry Camera
          </button>
        </div>
      )}

      {/* Display captured image */}
      {capturedImage ? (
        <div className="mb-4">
          <div className="relative border-2 border-gray-300 rounded-lg overflow-hidden">
            <img 
              src={capturedImage} 
              alt="Captured" 
              className="w-full object-contain"
              style={{ maxHeight: "300px" }}
            />
            <button
              onClick={(e) => {
                e.preventDefault();
                retakePhoto();
              }}
              type="button"
              className="absolute top-2 right-2 bg-red-600 text-white p-2 rounded-full hover:bg-red-700"
              title="Retake Photo"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clipRule="evenodd" />
              </svg>
            </button>
          </div>
          <p className="text-center text-sm mt-2 text-green-600">Photo captured successfully</p>
        </div>
      ) : isCameraOpen ? (
        <div className="relative border-2 border-gray-300 rounded-lg overflow-hidden mb-4">
          {/* Simplified video element with minimal styling */}
          <video 
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-auto"
            style={{ 
              minHeight: '240px',
              backgroundColor: '#000',
              display: 'block'
            }} 
          />
          
          {/* Capture button */}
          <div className="absolute bottom-3 left-1/2 transform -translate-x-1/2">
            <button
              onClick={(e) => {
                e.preventDefault();
                capturePhoto();
              }}
              type="button"
              className="bg-blue-600 text-white p-3 rounded-full hover:bg-blue-700 shadow-md"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M4 5a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-1.586a1 1 0 01-.707-.293l-1.121-1.121A2 2 0 0011.172 3H8.828a2 2 0 00-1.414.586L6.293 4.707A1 1 0 015.586 5H4zm6 9a3 3 0 100-6 3 3 0 000 6z" clipRule="evenodd" />
              </svg>
            </button>
          </div>
          
          {/* Close button */}
          <button
            onClick={(e) => {
              e.preventDefault();
              closeCamera();
            }}
            type="button"
            className="absolute top-2 right-2 bg-gray-700 text-white p-2 rounded-full hover:bg-gray-800 shadow-md"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </button>
        </div>
      ) : (
        <button
          onClick={(e) => {
            e.preventDefault();
            openCamera();
          }}
          type="button"
          className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg flex items-center justify-center space-x-2"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M4 5a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-1.586a1 1 0 01-.707-.293l-1.121-1.121A2 2 0 0011.172 3H8.828a2 2 0 00-1.414.586L6.293 4.707A1 1 0 015.586 5H4zm6 9a3 3 0 100-6 3 3 0 000 6z" clipRule="evenodd" />
          </svg>
          <span>{buttonText}</span>
        </button>
      )}

      {/* Hidden canvas for capturing */}
      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
};

export default CameraCapture;
