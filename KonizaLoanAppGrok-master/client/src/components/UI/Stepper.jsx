import React from 'react';

const Stepper = ({ steps, currentStep, setCurrentStep }) => (
  <div className="flex justify-center mb-6 gap-0 w-full">
    {steps.map((step, idx) => (
      <div key={step.key} className="flex items-center w-full">
        <button
          type="button"
          className={`w-full px-6 py-3 font-semibold border-2 transition
            ${
              currentStep === idx
                ? 'bg-blue-600 text-white border-blue-700'
                : 'bg-gray-100 text-gray-700 border-gray-300'
            }
            ${idx === 0 ? 'rounded-l-lg' : ''}
            ${idx === steps.length - 1 ? 'rounded-r-lg' : ''}
            ${idx > 0 && 'border-l-0'}
          `}
          onClick={() => setCurrentStep(idx)}
          disabled={idx > currentStep}
        >
          {step.label}
        </button>
        {idx < steps.length - 1 && (
          <span className="w-4 h-2 flex items-center justify-center">
            <svg width="16" height="16" className="mx-1" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M2 8h12M10 4l4 4-4 4" />
            </svg>
          </span>
        )}
      </div>
    ))}
  </div>
);

export default Stepper;