import {
  AnimatePresence,
  motion,
  type TargetAndTransition,
  type Variants,
} from 'framer-motion';
import React from 'react';

type PresetType = 'blur' | 'shake' | 'scale' | 'fade' | 'slide';

export type TextEffectProps = {
  children: string;
  per?: 'word' | 'char' | 'line';
  as?: keyof React.JSX.IntrinsicElements;
  variants?: {
    container?: Variants;
    item?: Variants;
  };
  className?: string;
  itemClassName?: string;
  getItemStyle?: (index: number, total: number, segment: string) => React.CSSProperties;
  preset?: PresetType;
  delay?: number;
  trigger?: boolean;
  mode?: 'popLayout' | 'wait';
  onAnimationComplete?: () => void;
  segmentWrapperClassName?: string;
};

function cn(...classes: Array<string | undefined | null | false>): string {
  return classes.filter(Boolean).join(' ');
}

const defaultStaggerTimes: Record<'char' | 'word' | 'line', number> = {
  char: 0.03,
  word: 0.05,
  line: 0.1,
};

const defaultContainerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
    },
  },
  exit: {
    transition: { staggerChildren: 0.05, staggerDirection: -1 },
  },
};

const defaultItemVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
  },
  exit: { opacity: 0 },
};

const presetVariants: Record<
  PresetType,
  { container: Variants; item: Variants }
> = {
  blur: {
    container: defaultContainerVariants,
    item: {
      hidden: { opacity: 0, filter: 'blur(12px)' },
      visible: { opacity: 1, filter: 'blur(0px)' },
      exit: { opacity: 0, filter: 'blur(12px)' },
    },
  },
  shake: {
    container: defaultContainerVariants,
    item: {
      hidden: { x: 0 },
      visible: { x: [-5, 5, -5, 5, 0], transition: { duration: 0.5 } },
      exit: { x: 0 },
    },
  },
  scale: {
    container: defaultContainerVariants,
    item: {
      hidden: { opacity: 0, scale: 0 },
      visible: { opacity: 1, scale: 1 },
      exit: { opacity: 0, scale: 0 },
    },
  },
  fade: {
    container: defaultContainerVariants,
    item: {
      hidden: { opacity: 0 },
      visible: { opacity: 1 },
      exit: { opacity: 0 },
    },
  },
  slide: {
    container: defaultContainerVariants,
    item: {
      hidden: { opacity: 0, y: 20 },
      visible: { opacity: 1, y: 0 },
      exit: { opacity: 0, y: 20 },
    },
  },
};

const AnimationComponent: React.FC<{
  segment: string;
  variants: Variants;
  per: 'line' | 'word' | 'char';
  segmentWrapperClassName?: string;
  itemClassName?: string;
  itemStyle?: React.CSSProperties;
}> = React.memo(
  ({
    segment,
    variants,
    per,
    segmentWrapperClassName,
    itemClassName,
    itemStyle,
  }) => {
    const content =
      per === 'line' ? (
        <motion.span
          variants={variants}
          className={cn('block', itemClassName)}
          style={itemStyle}
        >
          {segment}
        </motion.span>
      ) : per === 'word' ? (
        <motion.span
          aria-hidden="true"
          variants={variants}
          className={cn('inline-block whitespace-pre', itemClassName)}
          style={itemStyle}
        >
          {segment}
        </motion.span>
      ) : (
        <motion.span
          aria-hidden="true"
          variants={variants}
          className={cn('inline-block whitespace-pre', itemClassName)}
          style={itemStyle}
        >
          {segment === ' ' ? '\u00A0' : segment}
        </motion.span>
      );

    if (!segmentWrapperClassName) {
      return content;
    }

    const defaultWrapperClassName = per === 'line' ? 'block' : 'inline-block';
    return (
      <span className={cn(defaultWrapperClassName, segmentWrapperClassName)}>
        {content}
      </span>
    );
  }
);

AnimationComponent.displayName = 'AnimationComponent';

export function TextEffect({
  children,
  per = 'word',
  as = 'p',
  variants,
  className,
  itemClassName,
  getItemStyle,
  preset,
  delay = 0,
  trigger = true,
  mode = 'popLayout',
  onAnimationComplete,
  segmentWrapperClassName,
}: TextEffectProps) {
  let segments: string[];
  if (per === 'line') {
    segments = children.split('\n');
  } else if (per === 'word') {
    segments = children.split(/(\s+)/);
  } else {
    segments = Array.from(children);
  }

  const MotionTag = motion[as as keyof typeof motion] as typeof motion.div;
  const selectedVariants = preset
    ? presetVariants[preset]
    : { container: defaultContainerVariants, item: defaultItemVariants };
  const containerVariants = variants?.container || selectedVariants.container;
  const itemVariants = variants?.item || selectedVariants.item;
  const ariaLabel = per === 'line' ? undefined : children;
  const stagger = defaultStaggerTimes[per];

  const visibleTransition = (containerVariants.visible as TargetAndTransition)
    ?.transition;
  const delayedContainerVariants: Variants = {
    hidden: containerVariants.hidden,
    visible: {
      ...(containerVariants.visible as TargetAndTransition),
      transition: {
        ...visibleTransition,
        staggerChildren:
          (visibleTransition as { staggerChildren?: number } | undefined)
            ?.staggerChildren ?? stagger,
        delayChildren: delay,
      },
    },
    exit: containerVariants.exit,
  };

  return (
    <AnimatePresence mode={mode}>
      {trigger && (
        <MotionTag
          initial="hidden"
          animate="visible"
          exit="exit"
          aria-label={ariaLabel}
          variants={delayedContainerVariants}
          className={cn('whitespace-pre-wrap', className)}
          onAnimationComplete={onAnimationComplete}
        >
          {segments.map((segment, index) => (
            <AnimationComponent
              key={`${per}-${index}-${segment}`}
              segment={segment}
              variants={itemVariants}
              per={per}
              segmentWrapperClassName={segmentWrapperClassName}
              itemClassName={itemClassName}
              itemStyle={
                getItemStyle ? getItemStyle(index, segments.length, segment) : undefined
              }
            />
          ))}
        </MotionTag>
      )}
    </AnimatePresence>
  );
}
