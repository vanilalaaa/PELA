import React from 'react';
import { useTranslation } from 'react-i18next';
import { Chip } from '../../../core/ui/components';
import { SparkleIcon } from '../../../core/ui/icons';
import { promptSourceBadge, type PromptSource } from '../application';

/** Chip nguồn đề (GAP-84): "AI tạo" kèm icon tia sáng, "Tự do"; đề trong kho không có chip. */
export function PromptSourceChip({ source, testID }: { source: PromptSource; testID?: string }) {
  const { t } = useTranslation();
  const badge = promptSourceBadge(source);
  if (!badge) return null;
  return badge === 'ai' ? (
    <Chip label={t('writing.source.ai')} tone="sky" renderIcon={(color, size) => <SparkleIcon size={size} color={color} />} testID={testID} />
  ) : (
    <Chip label={t('writing.source.freeform')} tone="neutral" testID={testID} />
  );
}
