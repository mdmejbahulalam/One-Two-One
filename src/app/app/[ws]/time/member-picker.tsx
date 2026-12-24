'use client';

import { useRouter } from 'next/navigation';
import { Field } from '@/components/ui/field';
import { Select, type SelectOption } from '@/components/ui/select';

export function MemberPicker({
  value,
  members,
  base,
  week,
}: {
  value: string;
  members: SelectOption[];
  base: string;
  week: string;
}) {
  const router = useRouter();
  return (
    <Field label="Member">
      <Select
        value={value}
        options={members}
        onValueChange={(m) => {
          router.push(`${base}?week=${week}&member=${m}`);
        }}
      />
    </Field>
  );
}
