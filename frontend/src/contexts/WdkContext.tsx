import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { walletAPI } from '../services/api';

type ChainType = 'ethereum' | 'bitcoin' | 'blockdag';

interface WdkContextType {
  isReady: boolean;
  address: string | null;
  balance: string | null;
  selectedChain: ChainType;
  addresses: {
    ethereum: string | null;
    bitcoin: string | null;
    blockdag: string | null;
  };
  balances: {
    ethereum: string | null;
    bitcoin: string | null;
    blockdag: string | null;
  };
  isLoading: boolean;
  error: string | null;
  seedPhrase: string | null;
  generateWallet: () => Promise<void>;
  restoreWallet: (seedPhrase: string) => Promise<void>;
  restoreWalletFromStorage: (pin: string) => Promise<void>;
  clearError: () => void;
  refreshBalance: (chain?: ChainType) => Promise<void>;
  setSelectedChain: (chain: ChainType) => void;
  getAddress: (chain: ChainType) => string | null;
}

// Create context with undefined as default, but we'll ensure it's always provided
const WdkContext = createContext<WdkContextType | null>(null);

export const WdkProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [isReady, setIsReady] = useState(false);
  const [selectedChain, setSelectedChain] = useState<ChainType>('ethereum');
  const [addresses, setAddresses] = useState<{
    ethereum: string | null;
    bitcoin: string | null;
    blockdag: string | null;
  }>({
    ethereum: null,
    bitcoin: null,
    blockdag: null,
  });
  const [balances, setBalances] = useState<{
    ethereum: string | null;
    bitcoin: string | null;
    blockdag: string | null;
  }>({
    ethereum: null,
    bitcoin: null,
    blockdag: null,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seedPhrase, setSeedPhrase] = useState<string | null>(null);

  // Computed values for backward compatibility
  const address = addresses[selectedChain];
  const balance = balances[selectedChain];

  const clearError = () => setError(null);

  const getAddress = (chain: ChainType): string | null => {
    return addresses[chain];
  };

  const refreshBalance = async (chain?: ChainType) => {
    const targetChain = chain || selectedChain;
    if (!isReady || !addresses[targetChain]) {
      console.log(`⏸️  Skipping balance refresh for ${targetChain} - wallet not ready or no address`);
      return;
    }
    
    try {
      console.log(`🔄 [refreshBalance] Fetching balance for ${targetChain}:`, addresses[targetChain]);
      const balanceResult = await walletAPI.getBalance(targetChain);
      console.log(`✅ [refreshBalance] Balance fetched for ${targetChain}:`, balanceResult.balance);
      setBalances(prev => ({
        ...prev,
        [targetChain]: balanceResult.balance
      }));
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      console.error(`❌ [refreshBalance] Failed to refresh balance for ${targetChain}:`, errorMsg);
      if (!errorMsg.includes('not initialized')) {
        console.warn(`Failed to refresh balance for ${targetChain}:`, errorMsg);
      }
    }
  };

  const generateWallet = async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      console.log('🔐 Generating new wallet...');
      
      // Initialize wallet with new seed
      const initResult = await walletAPI.initialize();
      
      if (!initResult.success) {
        throw new Error('Failed to initialize wallet');
      }

      // Set all addresses
      setAddresses({
        ethereum: initResult.accounts.ethereum.address,
        bitcoin: initResult.accounts.bitcoin.address,
        blockdag: initResult.accounts.blockdag.address,
      });
      
      // Store seed phrase (will be encrypted with PIN later)
      if (initResult.seedPhrase) {
        setSeedPhrase(initResult.seedPhrase);
        // Don't store in localStorage - will be stored in IndexedDB with PIN encryption
      }
      
      // Set ready state
      setIsReady(true);
      console.log('✅ Wallet generated successfully');
      
      // Fetch balances after a short delay to ensure backend session is ready
      setTimeout(async () => {
        try {
          const [ethBalance, btcBalance, bdagBalance] = await Promise.allSettled([
            walletAPI.getBalance('ethereum'),
            walletAPI.getBalance('bitcoin'),
            walletAPI.getBalance('blockdag'),
          ]);
          
          setBalances({
            ethereum: ethBalance.status === 'fulfilled' ? ethBalance.value.balance : '0',
            bitcoin: btcBalance.status === 'fulfilled' ? btcBalance.value.balance : '0',
            blockdag: bdagBalance.status === 'fulfilled' ? bdagBalance.value.balance : '0',
          });
        } catch (balanceErr) {
          console.warn('Could not fetch initial balances:', balanceErr);
          setBalances({
            ethereum: '0',
            bitcoin: '0',
            blockdag: '0',
          });
        }
      }, 200);
      
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to generate wallet';
      console.error('❌ Generate wallet error:', errorMessage);
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const restoreWallet = async (seedPhraseInput: string) => {
    console.log('🔄 [restoreWallet] Starting with seed phrase...');
    setIsLoading(true);
    setError(null);
    
    try {
      // Validate seed phrase format
      const words = seedPhraseInput.trim().split(/\s+/);
      if (words.length !== 12) {
        throw new Error('Seed phrase must be exactly 12 words');
      }
      
      console.log('🔄 [restoreWallet] Calling walletAPI.initialize...');
      // Initialize with provided seed
      const initResult = await walletAPI.initialize(seedPhraseInput);
      
      if (!initResult.success) {
        throw new Error('Failed to restore wallet');
      }

      console.log('🔄 [restoreWallet] Wallet initialized');

      // Set all addresses
      setAddresses({
        ethereum: initResult.accounts.ethereum.address,
        bitcoin: initResult.accounts.bitcoin.address,
        blockdag: initResult.accounts.blockdag.address,
      });
      setSeedPhrase(seedPhraseInput);
      setIsReady(true);
      setIsLoading(false);
      
      console.log('✅ [restoreWallet] State updated - isReady: TRUE');
      console.log('✅ [restoreWallet] Wallet restored successfully');
      
      // Fetch balances after a short delay to ensure backend session is ready
      setTimeout(async () => {
        try {
          console.log('🔄 [restoreWallet] Fetching balances...');
          const [ethBalance, btcBalance, bdagBalance] = await Promise.allSettled([
            walletAPI.getBalance('ethereum'),
            walletAPI.getBalance('bitcoin'),
            walletAPI.getBalance('blockdag'),
          ]);
          
          setBalances({
            ethereum: ethBalance.status === 'fulfilled' ? ethBalance.value.balance : '0',
            bitcoin: btcBalance.status === 'fulfilled' ? btcBalance.value.balance : '0',
            blockdag: bdagBalance.status === 'fulfilled' ? bdagBalance.value.balance : '0',
          });
          console.log('✅ [restoreWallet] Balances fetched');
        } catch (balanceErr) {
          console.warn('⚠️ [restoreWallet] Could not fetch initial balances:', balanceErr);
          setBalances({
            ethereum: '0',
            bitcoin: '0',
            blockdag: '0',
          });
        }
      }, 200);
      
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to restore wallet';
      console.error('❌ [restoreWallet] Error:', errorMessage, err);
      setError(errorMessage);
      setIsReady(false); // Ensure isReady is false on error
      setIsLoading(false);
      console.log('🔄 [restoreWallet] Error - Loading set to false, isReady: false');
    }
    // Note: No finally block needed - loading is handled in try/catch
    // isReady is set in try block on success, false in catch on error
  };

  // Restore wallet from IndexedDB using PIN
  const restoreWalletFromStorage = async (pin: string) => {
    console.log('🔓 [restoreWalletFromStorage] Starting...');
    setIsLoading(true);
    setError(null);
    
    try {
      console.log('🔓 [restoreWalletFromStorage] Getting seed phrase from IndexedDB...');
      
      // Get seed phrase from IndexedDB
      const { secureStorage } = await import('../utils/secureStorage');
      await secureStorage.init();
      const seedPhrase = await secureStorage.getSeedPhrase(pin);
      
      if (!seedPhrase) {
        throw new Error('Failed to retrieve seed phrase - incorrect PIN?');
      }

      console.log('🔓 [restoreWalletFromStorage] Seed phrase retrieved, restoring wallet...');

      // Restore wallet with seed phrase
      // Note: restoreWallet will set isReady=true and setIsLoading(false) on success
      await restoreWallet(seedPhrase);
      
      // Wait a tick for React state to update
      await new Promise(resolve => setTimeout(resolve, 50));
      
      console.log('✅ [restoreWalletFromStorage] Wallet restored successfully');
      console.log('✅ [restoreWalletFromStorage] State should now be: isReady=true, isLoading=false');
      
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to restore wallet from storage';
      console.error('❌ [restoreWalletFromStorage] Error:', errorMessage, err);
      setError(errorMessage);
      setIsReady(false);
      setIsLoading(false); // Set loading to false on error
      throw err; // Re-throw so caller can handle
    }
    // Don't set isLoading to false here - restoreWallet handles it
  };

  // Auto-restore on mount if seed exists in IndexedDB
  useEffect(() => {
    const autoRestore = async () => {
      // Don't auto-restore if already ready or loading
      if (isReady || isLoading) {
        return;
      }

      try {
        // Check IndexedDB first (new secure storage)
        const { secureStorage } = await import('../utils/secureStorage');
        await secureStorage.init();
        const hasWallet = await secureStorage.hasWallet();
        
        if (hasWallet) {
          // Wallet exists in IndexedDB, but we need PIN to decrypt
          // So we don't auto-restore here - user must unlock with PIN
          // Just mark that wallet exists
          console.log('🔐 Wallet found in IndexedDB - waiting for PIN unlock');
          return;
        }

        // Fallback: Check localStorage (legacy)
        const storedSeed = localStorage.getItem('wallet_seed');
        const wasInitialized = localStorage.getItem('wallet_initialized');
        
        if (storedSeed && wasInitialized === 'true') {
          try {
            const decodedSeed = atob(storedSeed);
            await restoreWallet(decodedSeed);
          } catch (err) {
            console.error('Auto-restore failed:', err);
            // Clear invalid data
            localStorage.removeItem('wallet_seed');
            localStorage.removeItem('wallet_initialized');
          }
        }
      } catch (err) {
        console.error('Auto-restore check failed:', err);
      }
    };

    autoRestore();
  }, []); // Empty dependency array - only run once on mount

  // Refresh balances periodically when wallet is ready
  useEffect(() => {
    if (!isReady || isLoading) {
      return;
    }

    console.log('✅ [useEffect] Wallet is ready, setting up balance refresh...');

    const initialDelay = setTimeout(() => {
      console.log('🔄 [useEffect] Initial balance refresh triggered');
      refreshBalance('ethereum');
      refreshBalance('bitcoin');
      refreshBalance('blockdag');
    }, 3000);

    const interval = setInterval(() => {
      console.log('🔄 [useEffect] Periodic balance refresh triggered');
      refreshBalance('ethereum');
      refreshBalance('bitcoin');
      refreshBalance('blockdag');
    }, 10000);

    return () => {
      clearTimeout(initialDelay);
      clearInterval(interval);
    };
  }, [isReady, isLoading]);

  return (
    <WdkContext.Provider
      value={{
        isReady,
        address,
        balance,
        selectedChain,
        addresses,
        balances,
        isLoading,
        error,
        seedPhrase,
        generateWallet,
        restoreWallet,
        restoreWalletFromStorage,
        clearError,
        refreshBalance,
        setSelectedChain,
        getAddress,
      }}
    >
      {children}
    </WdkContext.Provider>
  );
};

export const useWdk = (): WdkContextType => {
  const context = useContext(WdkContext);
  if (context === null) {
    throw new Error('useWdk must be used within WdkProvider');
  }
  return context;
};

