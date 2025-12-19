import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ArrowUpDown, Settings, AlertCircle, TrendingUp, CheckCircle, ExternalLink, Search, X } from 'lucide-react';
import { useWdk } from '../contexts/WdkContext';
import { useTokenList, useTokenBalance } from '../hooks/useTokenTransfer';
import { useSwapQuote, useSwapExecute } from '../hooks/useSwap';

interface SwapScreenProps {
  onBack: () => void;
}

export const SwapScreen: React.FC<SwapScreenProps> = ({ onBack }) => {
  const { address, balance, refreshBalance, selectedChain } = useWdk();
  const { data: tokenList, isLoading: tokenListLoading, error: tokenListError } = useTokenList(selectedChain);
  const [fromToken, setFromToken] = useState('native');
  const [toToken, setToToken] = useState('');
  const [fromAmount, setFromAmount] = useState('');
  const [slippage, setSlippage] = useState(0.5);
  const [showSlippage, setShowSlippage] = useState(false);
  const [showFromTokenSelector, setShowFromTokenSelector] = useState(false);
  const [showToTokenSelector, setShowToTokenSelector] = useState(false);
  const [tokenSearchQuery, setTokenSearchQuery] = useState('');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fromButtonRef = useRef<HTMLButtonElement>(null);
  const toButtonRef = useRef<HTMLButtonElement>(null);
  const [fromModalPosition, setFromModalPosition] = useState({ top: 0, left: 0 });
  const [toModalPosition, setToModalPosition] = useState({ top: 0, left: 0 });

  // Get token balances
  const { data: fromTokenBalance } = useTokenBalance(
    fromToken === 'native' ? null : fromToken,
    address,
    fromToken !== 'native' && !!fromToken
  );
  const { data: toTokenBalance } = useTokenBalance(
    toToken === 'native' ? null : toToken,
    address,
    toToken !== 'native' && !!toToken
  );

  const { data: quote, isLoading: quoteLoading } = useSwapQuote(
    fromToken,
    toToken || null,
    fromAmount || null,
    slippage,
    !!fromToken && !!toToken && !!fromAmount && parseFloat(fromAmount) > 0
  );

  const swapMutation = useSwapExecute();

  // Calculate modal positions when selectors are shown
  useEffect(() => {
    if (showFromTokenSelector && fromButtonRef.current) {
      const rect = fromButtonRef.current.getBoundingClientRect();
      setFromModalPosition({
        top: rect.bottom + 8,
        left: rect.left
      });
    }
  }, [showFromTokenSelector]);

  useEffect(() => {
    if (showToTokenSelector && toButtonRef.current) {
      const rect = toButtonRef.current.getBoundingClientRect();
      setToModalPosition({
        top: rect.bottom + 8,
        left: rect.left
      });
    }
  }, [showToTokenSelector]);

  // Close modals when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (showFromTokenSelector && fromButtonRef.current && !fromButtonRef.current.contains(e.target as Node)) {
        const modal = document.querySelector('[data-from-token-modal]');
        if (modal && !modal.contains(e.target as Node)) {
          setShowFromTokenSelector(false);
        }
      }
      if (showToTokenSelector && toButtonRef.current && !toButtonRef.current.contains(e.target as Node)) {
        const modal = document.querySelector('[data-to-token-modal]');
        if (modal && !modal.contains(e.target as Node)) {
          setShowToTokenSelector(false);
        }
      }
    };

    if (showFromTokenSelector || showToTokenSelector) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showFromTokenSelector, showToTokenSelector]);

  const handleSwap = async () => {
    if (!fromToken || !toToken || !fromAmount) {
      return;
    }

    setSuccessMessage(null);
    setErrorMessage(null);

    try {
      const result = await swapMutation.mutateAsync({
        fromToken,
        toToken,
        amount: fromAmount,
        slippage,
      });

      // Show success message
      setSuccessMessage(`Swap successful! Transaction: ${result.hash?.slice(0, 10)}...`);

      // Refresh balance
      await refreshBalance();

      // Clear form after 3 seconds
      setTimeout(() => {
        setFromAmount('');
        setSuccessMessage(null);
      }, 3000);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Failed to execute swap';
      setErrorMessage(errorMsg);
      console.error('Swap error:', error);
    }
  };

  const handleSwitchTokens = () => {
    const temp = fromToken;
    setFromToken(toToken);
    setToToken(temp);
    setFromAmount('');
  };

  const fromTokenData = fromToken === 'native'
    ? { symbol: 'ETH', decimals: 18, address: 'native', name: 'Ethereum' }
    : tokenList?.tokens.find(t => t.address === fromToken);

  const toTokenData = toToken === 'native'
    ? { symbol: 'ETH', decimals: 18, address: 'native', name: 'Ethereum' }
    : tokenList?.tokens.find(t => t.address === toToken);

  const formatBalance = (bal: string | null) => {
    if (!bal) return '0.00';
    return parseFloat(bal).toFixed(4);
  };

  // Calculate USD value (placeholder - in production, fetch from price API)
  const formatUSD = (amount: string | null, tokenSymbol: string | undefined) => {
    if (!amount || parseFloat(amount) === 0) return '$0.00';
    // Placeholder prices - in production, fetch from price API
    const priceMap: Record<string, number> = {
      'ETH': 2500,
      'BTC': 45000,
      'BDAG': 1,
      'USDT': 1,
      'USDC': 1,
      'DAI': 1,
    };
    const price = priceMap[tokenSymbol || 'ETH'] || 1;
    const usdValue = parseFloat(amount) * price;
    return `$${usdValue.toFixed(2)}`;
  };

  // Filter tokens based on search query
  const filteredTokens = useMemo(() => {
    if (!tokenList?.tokens) {
      console.log('🔍 [SwapScreen] No token list available');
      return [];
    }
    console.log('🔍 [SwapScreen] Token list:', tokenList.tokens.length, 'tokens');
    if (!tokenSearchQuery.trim()) return tokenList.tokens;
    
    const query = tokenSearchQuery.toLowerCase().trim();
    const filtered = tokenList.tokens.filter(
      (token) =>
        token.name.toLowerCase().includes(query) ||
        token.symbol.toLowerCase().includes(query) ||
        token.address.toLowerCase().includes(query)
    );
    console.log('🔍 [SwapScreen] Filtered tokens:', filtered.length);
    return filtered;
  }, [tokenList, tokenSearchQuery]);

  const handleFromTokenSelect = (tokenAddress: string) => {
    setFromToken(tokenAddress);
    setShowFromTokenSelector(false);
    setTokenSearchQuery('');
    // If selected token is same as toToken, clear toToken
    if (tokenAddress === toToken) {
      setToToken('');
    }
  };

  const handleToTokenSelect = (tokenAddress: string) => {
    setToToken(tokenAddress);
    setShowToTokenSelector(false);
    setTokenSearchQuery('');
    // If selected token is same as fromToken, clear fromToken
    if (tokenAddress === fromToken) {
      setFromToken('native');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900">
      <div className="container mx-auto px-4 pt-8 pb-4 max-w-md overflow-visible">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex items-center justify-between mb-6"
        >
          <div className="flex items-center gap-4">
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={onBack}
              className="p-2 hover:bg-gray-800/50 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5 text-baifrost-teal" />
            </motion.button>
            <h1 className="text-2xl font-bold text-white">Swap</h1>
          </div>
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => setShowSlippage(!showSlippage)}
            className="p-2 hover:bg-gray-800/50 rounded-lg transition-colors"
          >
            <Settings className="w-5 h-5 text-baifrost-teal" />
          </motion.button>
        </motion.div>

        {/* Slippage Settings */}
        {showSlippage && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="card-cyber mb-4"
          >
            <h3 className="text-sm font-medium text-gray-300 mb-3">Slippage Tolerance</h3>
            <div className="flex gap-2 mb-3">
              {[0.1, 0.5, 1.0, 3.0].map((val) => (
                <button
                  key={val}
                  onClick={() => setSlippage(val)}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                    slippage === val
                      ? 'bg-gradient-baifrost text-white'
                      : 'bg-gray-700/50 text-gray-300 hover:bg-gray-700/70'
                  }`}
                >
                  {val}%
                </button>
              ))}
            </div>
            <input
              type="number"
              value={slippage}
              onChange={(e) => setSlippage(parseFloat(e.target.value) || 0)}
              className="w-full px-3 py-2 bg-gray-800/50 border border-baifrost-teal/20 rounded-lg text-white focus:outline-none focus:border-baifrost-teal/60"
              placeholder="Custom"
            />
          </motion.div>
        )}

        {/* From Token */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="card-cyber mb-4 overflow-visible"
        >
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="swap-from-amount-input" className="text-sm font-medium text-gray-300">From</label>
            <span className="text-xs text-gray-400">
              Balance: {fromToken === 'native' 
                ? formatBalance(balance) 
                : formatBalance(fromTokenBalance?.balance || null)} {fromTokenData?.symbol}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative z-50">
              <button 
                ref={fromButtonRef}
                onClick={() => {
                  setShowFromTokenSelector(!showFromTokenSelector);
                  setShowToTokenSelector(false);
                  setTokenSearchQuery('');
                }}
                className="flex items-center gap-2 px-3 py-2 bg-gray-700/50 rounded-lg hover:bg-gray-700/70 transition-colors relative z-50"
              >
                <div className="w-6 h-6 bg-gradient-baifrost rounded-full flex items-center justify-center">
                  <span className="text-white font-bold text-xs">{fromTokenData?.symbol?.slice(0, 3) || 'ETH'}</span>
                </div>
                <span className="text-white font-medium">{fromTokenData?.symbol || 'ETH'}</span>
                <span className="text-gray-400">▼</span>
              </button>
            </div>
            <div className="flex-1">
              <input
                id="swap-from-amount-input"
                type="text"
                value={fromAmount}
                onChange={(e) => setFromAmount(e.target.value)}
                placeholder="0.0"
                className="w-full px-3 py-2 bg-transparent text-2xl font-bold text-white placeholder-gray-600 focus:outline-none text-right"
              />
              <p className="text-xs text-gray-400 text-right mt-1">
                {fromAmount ? formatUSD(fromAmount, fromTokenData?.symbol) : '$0.00'}
              </p>
            </div>
          </div>
        </motion.div>

        {/* From Token Selector Modal - Fixed Position */}
        <AnimatePresence>
          {showFromTokenSelector && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              data-from-token-modal
              style={{
                position: 'fixed',
                top: `${fromModalPosition.top}px`,
                left: `${fromModalPosition.left}px`,
                zIndex: 9999
              }}
              className="w-80 bg-gray-800 border border-baifrost-teal/20 rounded-xl shadow-xl max-h-96 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
                    <div className="p-3 border-b border-gray-700">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                          type="text"
                          value={tokenSearchQuery}
                          onChange={(e) => setTokenSearchQuery(e.target.value)}
                          placeholder="Search tokens..."
                          className="w-full pl-10 pr-10 py-2 bg-gray-700/50 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-baifrost-teal/60"
                          onClick={(e) => e.stopPropagation()}
                        />
                        {tokenSearchQuery && (
                          <button
                            onClick={() => setTokenSearchQuery('')}
                            className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="overflow-y-auto max-h-80">
                      {tokenListLoading ? (
                        <div className="p-4 text-center text-gray-400">Loading tokens...</div>
                      ) : tokenListError ? (
                        <div className="p-4 text-center text-red-400">Failed to load tokens</div>
                      ) : (
                        <>
                          {/* Native Token */}
                          <div
                            onClick={() => handleFromTokenSelect('native')}
                            className="flex items-center gap-3 p-3 hover:bg-gray-700/30 rounded-lg cursor-pointer"
                          >
                            <div className="w-8 h-8 bg-gradient-baifrost rounded-full flex items-center justify-center">
                              <span className="text-white font-bold text-xs">ETH</span>
                            </div>
                            <div className="flex-1">
                              <p className="text-white font-medium">Ethereum</p>
                              <p className="text-xs text-gray-400">Native</p>
                            </div>
                            {fromToken === 'native' && (
                              <CheckCircle className="w-5 h-5 text-baifrost-teal" />
                            )}
                          </div>
                          {/* Token List */}
                          {filteredTokens.length > 0 ? (
                            filteredTokens
                              .filter((t) => t.address !== 'native' && t.address !== toToken)
                              .map((token) => (
                                <div
                                  key={token.address}
                                  onClick={() => handleFromTokenSelect(token.address)}
                                  className="flex items-center gap-3 p-3 hover:bg-gray-700/30 rounded-lg cursor-pointer"
                                >
                                  <div className="w-8 h-8 bg-baifrost-teal/20 rounded-full flex items-center justify-center">
                                    <span className="text-baifrost-teal font-bold text-xs">
                                      {token.symbol.slice(0, 3)}
                                    </span>
                                  </div>
                                  <div className="flex-1">
                                    <p className="text-white font-medium">{token.name}</p>
                                    <p className="text-xs text-gray-400">{token.symbol}</p>
                                  </div>
                                  {fromToken === token.address && (
                                    <CheckCircle className="w-5 h-5 text-baifrost-teal" />
                                  )}
                                </div>
                              ))
                          ) : tokenList?.tokens && tokenList.tokens.length > 0 ? (
                            <div className="p-4 text-center text-gray-400">No tokens match your search</div>
                          ) : (
                            <div className="p-4 text-center text-gray-400">No tokens available</div>
                          )}
                        </>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

        {/* Swap Arrow */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="flex justify-center -my-2 relative z-10"
        >
          <motion.button
            whileHover={{ scale: 1.1, rotate: 180 }}
            whileTap={{ scale: 0.9 }}
            onClick={handleSwitchTokens}
            className="p-3 bg-gray-800 border-2 border-baifrost-teal/30 rounded-full hover:border-baifrost-teal/60 transition-colors"
          >
            <ArrowUpDown className="w-5 h-5 text-baifrost-teal" />
          </motion.button>
        </motion.div>

        {/* To Token */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="card-cyber mb-4 overflow-visible"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-300">To</span>
            <span className="text-xs text-gray-400">
              Balance: {toToken === 'native' 
                ? formatBalance(balance) 
                : toToken 
                  ? formatBalance(toTokenBalance?.balance || null)
                  : '0.00'} {toTokenData?.symbol || 'Select'}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative z-50">
              <button 
                ref={toButtonRef}
                onClick={() => {
                  setShowToTokenSelector(!showToTokenSelector);
                  setShowFromTokenSelector(false);
                  setTokenSearchQuery('');
                }}
                className="flex items-center gap-2 px-3 py-2 bg-gray-700/50 rounded-lg hover:bg-gray-700/70 transition-colors relative z-50"
              >
                <div className="w-6 h-6 bg-baifrost-teal/20 rounded-full flex items-center justify-center">
                  <span className="text-baifrost-teal font-bold text-xs">{toTokenData?.symbol?.slice(0, 3) || '?'}</span>
                </div>
                <span className="text-white font-medium">{toTokenData?.symbol || 'Select Token'}</span>
                <span className="text-gray-400">▼</span>
              </button>
            </div>
            <div className="flex-1">
              <input
                id="swap-to-amount-input"
                type="text"
                value={quote?.quote?.amountOut || '0.0'}
                onChange={() => {}}
                placeholder="0.0"
                className="w-full px-3 py-2 bg-transparent text-2xl font-bold text-white placeholder-gray-600 focus:outline-none text-right"
                readOnly
              />
              <p className="text-xs text-gray-400 text-right mt-1">
                {quote?.quote?.amountOut ? formatUSD(quote.quote.amountOut, toTokenData?.symbol) : '--'}
              </p>
            </div>
          </div>
        </motion.div>

        {/* To Token Selector Modal - Fixed Position */}
        <AnimatePresence>
          {showToTokenSelector && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              data-to-token-modal
              style={{
                position: 'fixed',
                top: `${toModalPosition.top}px`,
                left: `${toModalPosition.left}px`,
                zIndex: 9999
              }}
              className="w-80 bg-gray-800 border border-baifrost-teal/20 rounded-xl shadow-xl max-h-96 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
                    <div className="p-3 border-b border-gray-700">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                          type="text"
                          value={tokenSearchQuery}
                          onChange={(e) => setTokenSearchQuery(e.target.value)}
                          placeholder="Search tokens..."
                          className="w-full pl-10 pr-10 py-2 bg-gray-700/50 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-baifrost-teal/60"
                          onClick={(e) => e.stopPropagation()}
                        />
                        {tokenSearchQuery && (
                          <button
                            onClick={() => setTokenSearchQuery('')}
                            className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="overflow-y-auto max-h-80">
                      {tokenListLoading ? (
                        <div className="p-4 text-center text-gray-400">Loading tokens...</div>
                      ) : tokenListError ? (
                        <div className="p-4 text-center text-red-400">Failed to load tokens</div>
                      ) : (
                        <>
                          {/* Native Token */}
                          <div
                            onClick={() => handleToTokenSelect('native')}
                            className="flex items-center gap-3 p-3 hover:bg-gray-700/30 rounded-lg cursor-pointer"
                          >
                            <div className="w-8 h-8 bg-gradient-baifrost rounded-full flex items-center justify-center">
                              <span className="text-white font-bold text-xs">ETH</span>
                            </div>
                            <div className="flex-1">
                              <p className="text-white font-medium">Ethereum</p>
                              <p className="text-xs text-gray-400">Native</p>
                            </div>
                            {toToken === 'native' && (
                              <CheckCircle className="w-5 h-5 text-baifrost-teal" />
                            )}
                          </div>
                          {/* Token List */}
                          {filteredTokens.length > 0 ? (
                            filteredTokens
                              .filter((t) => t.address !== 'native' && t.address !== fromToken)
                              .map((token) => (
                                <div
                                  key={token.address}
                                  onClick={() => handleToTokenSelect(token.address)}
                                  className="flex items-center gap-3 p-3 hover:bg-gray-700/30 rounded-lg cursor-pointer"
                                >
                                  <div className="w-8 h-8 bg-baifrost-teal/20 rounded-full flex items-center justify-center">
                                    <span className="text-baifrost-teal font-bold text-xs">
                                      {token.symbol.slice(0, 3)}
                                    </span>
                                  </div>
                                  <div className="flex-1">
                                    <p className="text-white font-medium">{token.name}</p>
                                    <p className="text-xs text-gray-400">{token.symbol}</p>
                                  </div>
                                  {toToken === token.address && (
                                    <CheckCircle className="w-5 h-5 text-baifrost-teal" />
                                  )}
                                </div>
                              ))
                          ) : tokenList?.tokens && tokenList.tokens.length > 0 ? (
                            <div className="p-4 text-center text-gray-400">No tokens match your search</div>
                          ) : (
                            <div className="p-4 text-center text-gray-400">No tokens available</div>
                          )}
                        </>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

        {/* Quote Info */}
        {quote && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="card-cyber mb-4"
          >
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-400">Price Impact</span>
                <span className="text-baifrost-teal">0.1%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Minimum Received</span>
                <span className="text-white">
                  {quote.quote?.amountOutMin || '0.0'} {toTokenData?.symbol}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Fee</span>
                <span className="text-white">0.3%</span>
              </div>
            </div>
          </motion.div>
        )}

        {/* Success Message */}
        <AnimatePresence>
          {successMessage && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mb-4 p-3 bg-baifrost-teal/20 border border-baifrost-teal/50 rounded-lg flex items-start gap-2"
            >
              <CheckCircle className="w-5 h-5 text-baifrost-teal flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-baifrost-teal text-sm font-medium">{successMessage}</p>
                {swapMutation.data?.hash && (
                  <a
                    href={`https://sepolia.etherscan.io/tx/${swapMutation.data.hash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-baifrost-teal/80 hover:text-baifrost-teal flex items-center gap-1 mt-1"
                  >
                    View on Etherscan
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Error Message */}
        <AnimatePresence>
          {errorMessage && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mb-4 p-3 bg-red-500/20 border border-red-500/50 rounded-lg flex items-start gap-2"
            >
              <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-red-400 text-sm">{errorMessage}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Swap Button */}
        <motion.button
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={handleSwap}
          disabled={!fromToken || !toToken || !fromAmount || parseFloat(fromAmount) <= 0 || swapMutation.isPending}
          className="w-full btn-primary py-4 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {swapMutation.isPending ? 'Swapping...' : 'Swap'}
        </motion.button>
      </div>
    </div>
  );
};

