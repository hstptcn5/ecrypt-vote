import { useState, useEffect } from 'react';
import { createInstance,initSDK,SepoliaConfig } from '@zama-fhe/relayer-sdk/bundle';

export function useZamaInstance() {
  const [instance, setInstance] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    const initZama = async () => {
      try {
        setIsLoading(true);
        setError(null);
        await initSDK()

        // Allow overriding relayer and RPC via environment for production
        // Vite envs must be prefixed with VITE_
        const relayerUrl = (import.meta as any).env?.VITE_FHE_RELAYER_URL;
        const rpcUrl = (import.meta as any).env?.VITE_RPC_URL;

        const config: any = { ...SepoliaConfig };
        if (relayerUrl) config.relayerUrl = relayerUrl;
        if (rpcUrl) {
          config.network = rpcUrl;
        } else if (typeof window !== 'undefined' && (window as any).ethereum) {
          // Fallback to injected provider if available
          config.network = (window as any).ethereum;
        }

        const zamaInstance = await createInstance(config);

        if (mounted) {
          setInstance(zamaInstance);
        }
      } catch (err) {
        console.error('Failed to initialize Zama instance:', err);
        if (mounted) {
          setError('Failed to initialize encryption service');
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    };

    initZama();

    return () => {
      mounted = false;
    };
  }, []);

  return { instance, isLoading, error };
}