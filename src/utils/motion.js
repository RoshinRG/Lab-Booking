export const quickTransition = { duration: 0.2, ease: "easeOut" };

export const pageVariants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: quickTransition },
  exit: { opacity: 0, y: -4, transition: quickTransition },
};

export const cardVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: quickTransition },
  exit: { opacity: 0, scale: 0.98, transition: quickTransition },
};

export const rowVariants = {
  hidden: { opacity: 0, y: 4 },
  visible: { opacity: 1, y: 0, transition: quickTransition },
  exit: { opacity: 0, y: -3, transition: quickTransition },
};

export const drawerVariants = {
  initial: { opacity: 0, x: 32 },
  animate: { opacity: 1, x: 0, transition: quickTransition },
  exit: { opacity: 0, x: 32, transition: quickTransition },
};

export const modalVariants = {
  initial: { opacity: 0, y: 8, scale: 0.99 },
  animate: { opacity: 1, y: 0, scale: 1, transition: quickTransition },
  exit: { opacity: 0, y: 5, scale: 0.99, transition: quickTransition },
};

export const fadeVariants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: quickTransition },
  exit: { opacity: 0, transition: quickTransition },
};

export const feedbackVariants = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: quickTransition },
  exit: { opacity: 0, y: 4, transition: quickTransition },
};

export const calendarVariants = {
  initial: { opacity: 0, x: 10 },
  animate: { opacity: 1, x: 0, transition: quickTransition },
  exit: { opacity: 0, x: -10, transition: quickTransition },
};

export const toastVariants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: quickTransition },
  exit: { opacity: 0, y: 8, transition: quickTransition },
};

export const successVariants = {
  initial: { scale: 0, opacity: 0 },
  animate: { scale: 1, opacity: 1, transition: quickTransition },
};

export const shakeVariants = {
  initial: { x: 0 },
  animate: { x: [0, -5, 5, -3, 3, 0], transition: { duration: 0.22 } },
};
