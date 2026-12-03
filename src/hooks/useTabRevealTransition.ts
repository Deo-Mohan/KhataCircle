/**
 * KhataCircle — Shared Tab Reveal & Skeleton Transition Hook
 * Coordinates smooth skeleton visibility followed by a soft fade-in and
 * increments `revealKey` right as real content becomes visible so
 * AnimatedNumber counters start cleanly from 0 on reveal.
 */

import { useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';

export function useTabRevealTransition(
  isLoading: boolean,
  isRefreshing: boolean,
  forceSkeleton = false,
  transitionTick = 0
) {
  const showSkeleton = Boolean(forceSkeleton) || (isLoading && !isRefreshing);
  const [revealKey, setRevealKey] = useState(0);
  const prevSkeletonRef = useRef(showSkeleton);
  const contentFade = useRef(new Animated.Value(showSkeleton ? 0 : 1)).current;

  useEffect(() => {
    if (prevSkeletonRef.current && !showSkeleton) {
      setRevealKey((prev) => prev + 1);
      contentFade.setValue(0.25);
      Animated.timing(contentFade, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }).start();
    } else if (!prevSkeletonRef.current && showSkeleton) {
      contentFade.setValue(0);
    }
    prevSkeletonRef.current = showSkeleton;
  }, [showSkeleton, contentFade]);

  useEffect(() => {
    if (!showSkeleton && transitionTick > 0) {
      setRevealKey((prev) => prev + 1);
    }
  }, [transitionTick, showSkeleton]);

  return {
    showSkeleton,
    revealKey,
    contentFade,
  };
}
