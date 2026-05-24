'use client';

import { useState, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Button } from '@/components/button';
import { Input } from '@/components/input';
import { Select } from '@/components/select';

const COMMON_BRANDS = [
  'LG', 'Samsung', 'Whirlpool', 'GE', 'Frigidaire', 'Maytag',
  'KitchenAid', 'Bosch', 'Electrolux', 'Kenmore', 'Other'
];

const AGE_RANGES = [
  { value: '<5', label: 'Less than 5 years' },
  { value: '5-10', label: '5-10 years' },
  { value: '10+', label: 'More than 10 years' },
];

export default function IdentifyPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [serial, setSerial] = useState('');
  const [ageRange, setAgeRange] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setScanning(true);
    setScanError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/appliance-scan', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        throw new Error('Scan failed');
      }

      const result = await res.json();

      if (result.brand) setBrand(result.brand);
      if (result.model) setModel(result.model);
      if (result.serial) setSerial(result.serial);
      if (result.ageRange) setAgeRange(result.ageRange);

      if (!result.brand && !result.model) {
        setScanError('Could not read the label clearly. Please fill in the details manually.');
      }
    } catch {
      setScanError('Scan unavailable. Please fill in the details manually.');
    } finally {
      setScanning(false);
      // Reset input so the same photo can be re-scanned if needed
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleContinue = () => {
    sessionStorage.setItem('appliance_brand', brand);
    sessionStorage.setItem('appliance_model', model);
    sessionStorage.setItem('appliance_serial', serial);
    sessionStorage.setItem('appliance_age_range', ageRange);
    router.push(`/go/${params.token}/room`);
  };

  const canContinue = brand && model && ageRange;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-md mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">
          Appliance Details
        </h1>

        {/* Photo scan */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleScan}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={scanning}
          className="w-full flex items-center justify-center gap-2 py-3 px-4 mb-6 rounded-lg border-2 border-dashed border-blue-300 bg-blue-50 text-blue-700 font-medium hover:bg-blue-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {scanning ? (
            <>
              <span className="animate-spin">⏳</span>
              Scanning label…
            </>
          ) : (
            <>
              <span>📷</span>
              Scan Label Photo
            </>
          )}
        </button>

        {scanError && (
          <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
            {scanError}
          </div>
        )}

        <div className="space-y-4 mb-6">
          <Select
            label="Brand"
            required
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            options={COMMON_BRANDS.map(b => ({ value: b, label: b }))}
          />

          <Input
            label="Model Number"
            required
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="e.g., WM3500CW"
          />

          <Input
            label="Serial Number (Optional)"
            value={serial}
            onChange={(e) => setSerial(e.target.value)}
            placeholder="e.g., 12345ABC"
          />

          <Select
            label="Approximate Age"
            required
            value={ageRange}
            onChange={(e) => setAgeRange(e.target.value)}
            options={AGE_RANGES}
          />
        </div>

        <button
          onClick={() => setShowHelp(!showHelp)}
          className="text-sm text-blue-600 hover:underline mb-4"
        >
          Where to find model/serial numbers?
        </button>

        {showHelp && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4 text-sm text-gray-700">
            <p className="font-medium mb-2">Tip:</p>
            <p>
              Look for a label inside the door, behind a panel, or near the power connection.
              The model number is usually more prominent than the serial number.
            </p>
          </div>
        )}

        <Button
          fullWidth
          onClick={handleContinue}
          disabled={!canContinue}
        >
          Continue
        </Button>
      </div>
    </div>
  );
}
