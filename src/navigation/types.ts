import type {
  AllocationCreateResult,
  EmployeeReturnResult,
  IssueHhtResult,
  TlReturnRecordResult,
} from '../api/client';

export type InventoryDetailMetric =
  | 'total'
  | 'issued'
  | 'returned'
  | 'missing'
  | 'section';

export type InfraStackParamList = {
  InfraHome: undefined;
  Allocation: undefined;
  AllocationConfirm: { result: AllocationCreateResult };
  ReturnFromTl: undefined;
  ReturnFromTlConfirm: { result: TlReturnRecordResult };
  Inventory: undefined;
  InventoryDetail: {
    metric: InventoryDetailMetric;
    sectionId?: string | null;
    sectionName?: string | null;
  };
  Alerts: undefined;
};

export type TlStackParamList = {
  TlHome: undefined;
  Issue: undefined;
  IssueConfirm: { result: IssueHhtResult };
  Return: undefined;
  ReturnConfirm: { result: EmployeeReturnResult };
  Status: undefined;
  Alerts: undefined;
};

export type AdminStackParamList = {
  AdminDashboard: undefined;
  AdminEmployees: undefined;
  AdminEmployeeNew: undefined;
  AdminTeamLeads: undefined;
  AdminTeamLeadNew: undefined;
  AdminTlSection: {
    tlId: string;
    tlName: string;
    /** Section id from team-leads list; assign screen highlights it. */
    currentSectionId?: string | null;
  };
  AdminDevices: undefined;
  AdminDeviceNew: undefined;
  AdminDeviceAssign: { deviceId: string; deviceNo: string };
  AdminSections: undefined;
  AdminSectionForm: { sectionId?: string };
};

export type RootStackParamList = {
  Login: undefined;
  AdminApp: undefined;
  InfraApp: undefined;
  TlApp: undefined;
};
