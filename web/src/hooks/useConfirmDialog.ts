'use client';

import { useApp } from '@/context/AppContext';
import { ConfirmDialogOptions } from '@/context/AppContext';

export function useConfirmDialog() {
  const { showConfirmDialog, closeConfirmDialog, confirmDialog } = useApp();

  const confirmAction = (options: ConfirmDialogOptions) => {
    showConfirmDialog(options);
  };

  return {
    isOpen: !!confirmDialog,
    dialogOptions: confirmDialog,
    confirmAction,
    closeConfirmDialog
  };
}
