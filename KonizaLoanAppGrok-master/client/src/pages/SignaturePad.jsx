// SignaturePad.js
import React, { useRef, useState } from 'react';
import SignatureCanvas from 'react-signature-canvas';

const SignaturePad = ({ onSave }) => {
  const sigCanvas = useRef(null);
  const [isSigned, setIsSigned] = useState(false);

  const clear = () => {
    sigCanvas.current.clear();
    setIsSigned(false);
  };

  const save = () => {
    if (sigCanvas.current.isEmpty()) {
      alert('Please provide a signature first');
      return;
    }
    const signatureData = sigCanvas.current.toDataURL('image/png');
    onSave(signatureData);
  };

  return (
    <div className="signature-container">
      <div className="signature-pad-wrapper">
        <SignatureCanvas
          ref={sigCanvas}
          penColor="black"
          canvasProps={{
            width: 500,
            height: 200,
            className: 'signature-canvas',
          }}
          onEnd={() => setIsSigned(true)}
        />
      </div>
      <div className="signature-controls">
        <button type="button" className="btn btn-secondary" onClick={clear}>
          Clear
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={save}
          disabled={!isSigned}
        >
          Save Signature
        </button>
      </div>
      <style jsx>{`
        .signature-container {
          margin: 20px 0;
        }
        .signature-pad-wrapper {
          border: 1px solid #ccc;
          border-radius: 4px;
          background-color: #f9f9f9;
          margin-bottom: 10px;
        }
        .signature-controls {
          display: flex;
          gap: 10px;
        }
      `}</style>
    </div>
  );
};

export default SignaturePad;