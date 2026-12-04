'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout';
import { AdminUsersList } from './_components/AdminUsersList';

export default function AdminUsersPage() {
  return (
    <DashboardShell>
      <AdminUsersList />
    </DashboardShell>
  );
}
