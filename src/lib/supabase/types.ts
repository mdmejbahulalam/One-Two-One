export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      activities: {
        Row: {
          actor_id: string | null;
          actor_kind: Database['public']['Enums']['actor_kind'];
          body: string | null;
          client_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          kind: Database['public']['Enums']['activity_kind'];
          metadata: NonNullable<Json>;
          occurred_at: string;
          source: Database['public']['Enums']['activity_source'];
          subject: string | null;
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          actor_kind?: Database['public']['Enums']['actor_kind'];
          body?: string | null;
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind: Database['public']['Enums']['activity_kind'];
          metadata?: NonNullable<Json>;
          occurred_at?: string;
          source?: Database['public']['Enums']['activity_source'];
          subject?: string | null;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
          workspace_id: string;
        };
        Update: {
          actor_id?: string | null;
          actor_kind?: Database['public']['Enums']['actor_kind'];
          body?: string | null;
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: Database['public']['Enums']['activity_kind'];
          metadata?: NonNullable<Json>;
          occurred_at?: string;
          source?: Database['public']['Enums']['activity_source'];
          subject?: string | null;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'activities_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'activities_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      approvals: {
        Row: {
          change_request_id: string | null;
          client_id: string;
          comment: string | null;
          created_at: string;
          decided_by: string | null;
          decided_by_kind: Database['public']['Enums']['actor_kind'];
          decision: Database['public']['Enums']['approval_decision'];
          deliverable_id: string | null;
          id: string;
          on_behalf_reason: string | null;
          subject_type: Database['public']['Enums']['approval_subject'];
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          change_request_id?: string | null;
          client_id: string;
          comment?: string | null;
          created_at?: string;
          decided_by?: string | null;
          decided_by_kind: Database['public']['Enums']['actor_kind'];
          decision: Database['public']['Enums']['approval_decision'];
          deliverable_id?: string | null;
          id?: string;
          on_behalf_reason?: string | null;
          subject_type: Database['public']['Enums']['approval_subject'];
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          change_request_id?: string | null;
          client_id?: string;
          comment?: string | null;
          created_at?: string;
          decided_by?: string | null;
          decided_by_kind?: Database['public']['Enums']['actor_kind'];
          decision?: Database['public']['Enums']['approval_decision'];
          deliverable_id?: string | null;
          id?: string;
          on_behalf_reason?: string | null;
          subject_type?: Database['public']['Enums']['approval_subject'];
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'approvals_change_request_id_fkey';
            columns: ['change_request_id'];
            isOneToOne: false;
            referencedRelation: 'change_requests';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'approvals_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'approvals_deliverable_id_fkey';
            columns: ['deliverable_id'];
            isOneToOne: false;
            referencedRelation: 'deliverables';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'approvals_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          actor_kind: Database['public']['Enums']['actor_kind'];
          after: Json | null;
          before: Json | null;
          created_at: string;
          entity_id: string | null;
          entity_type: string | null;
          id: string;
          ip: unknown;
          updated_at: string;
          user_agent: string | null;
          workspace_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          actor_kind: Database['public']['Enums']['actor_kind'];
          after?: Json | null;
          before?: Json | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string | null;
          id?: string;
          ip?: unknown;
          updated_at?: string;
          user_agent?: string | null;
          workspace_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          actor_kind?: Database['public']['Enums']['actor_kind'];
          after?: Json | null;
          before?: Json | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string | null;
          id?: string;
          ip?: unknown;
          updated_at?: string;
          user_agent?: string | null;
          workspace_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'audit_logs_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      change_request_events: {
        Row: {
          actor_id: string | null;
          actor_kind: Database['public']['Enums']['actor_kind'];
          after: NonNullable<Json>;
          before: Json | null;
          change_request_id: string;
          client_id: string;
          created_at: string;
          event: string;
          from_status: Database['public']['Enums']['change_request_status'] | null;
          id: string;
          to_status: Database['public']['Enums']['change_request_status'];
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          actor_kind: Database['public']['Enums']['actor_kind'];
          after: NonNullable<Json>;
          before?: Json | null;
          change_request_id: string;
          client_id: string;
          created_at?: string;
          event: string;
          from_status?: Database['public']['Enums']['change_request_status'] | null;
          id?: string;
          to_status: Database['public']['Enums']['change_request_status'];
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          actor_id?: string | null;
          actor_kind?: Database['public']['Enums']['actor_kind'];
          after?: NonNullable<Json>;
          before?: Json | null;
          change_request_id?: string;
          client_id?: string;
          created_at?: string;
          event?: string;
          from_status?: Database['public']['Enums']['change_request_status'] | null;
          id?: string;
          to_status?: Database['public']['Enums']['change_request_status'];
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'change_request_events_change_request_id_fkey';
            columns: ['change_request_id'];
            isOneToOne: false;
            referencedRelation: 'change_requests';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'change_request_events_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'change_request_events_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      change_requests: {
        Row: {
          client_id: string;
          created_at: string;
          currency: string;
          date_delta_days: number;
          decided_at: string | null;
          decided_by: string | null;
          decision_reason: string | null;
          description: string;
          fee_delta_minor: number;
          id: string;
          invoice_on_approval: boolean;
          milestone_id: string | null;
          number: string;
          project_id: string | null;
          requested_by: string | null;
          requested_by_kind: Database['public']['Enums']['requester_kind'];
          status: Database['public']['Enums']['change_request_status'];
          title: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          currency?: string;
          date_delta_days?: number;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_reason?: string | null;
          description?: string;
          fee_delta_minor?: number;
          id?: string;
          invoice_on_approval?: boolean;
          milestone_id?: string | null;
          number: string;
          project_id?: string | null;
          requested_by?: string | null;
          requested_by_kind: Database['public']['Enums']['requester_kind'];
          status?: Database['public']['Enums']['change_request_status'];
          title: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          currency?: string;
          date_delta_days?: number;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_reason?: string | null;
          description?: string;
          fee_delta_minor?: number;
          id?: string;
          invoice_on_approval?: boolean;
          milestone_id?: string | null;
          number?: string;
          project_id?: string | null;
          requested_by?: string | null;
          requested_by_kind?: Database['public']['Enums']['requester_kind'];
          status?: Database['public']['Enums']['change_request_status'];
          title?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'change_requests_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'change_requests_milestone_id_fkey';
            columns: ['milestone_id'];
            isOneToOne: false;
            referencedRelation: 'milestones';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'change_requests_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'change_requests_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      checklist_items: {
        Row: {
          checklist_id: string;
          client_id: string;
          created_at: string;
          done_at: string | null;
          done_by: string | null;
          due_date: string | null;
          id: string;
          owner_id: string | null;
          position: number;
          required: boolean;
          title: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          checklist_id: string;
          client_id: string;
          created_at?: string;
          done_at?: string | null;
          done_by?: string | null;
          due_date?: string | null;
          id?: string;
          owner_id?: string | null;
          position?: number;
          required?: boolean;
          title: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          checklist_id?: string;
          client_id?: string;
          created_at?: string;
          done_at?: string | null;
          done_by?: string | null;
          due_date?: string | null;
          id?: string;
          owner_id?: string | null;
          position?: number;
          required?: boolean;
          title?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'checklist_items_checklist_id_fkey';
            columns: ['checklist_id'];
            isOneToOne: false;
            referencedRelation: 'checklists';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'checklist_items_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'checklist_items_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      checklist_templates: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          items: NonNullable<Json>;
          name: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          items?: NonNullable<Json>;
          name: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          items?: NonNullable<Json>;
          name?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'checklist_templates_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      checklists: {
        Row: {
          client_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          template_id: string | null;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          template_id?: string | null;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          template_id?: string | null;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'checklists_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'checklists_template_id_fkey';
            columns: ['template_id'];
            isOneToOne: false;
            referencedRelation: 'checklist_templates';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'checklists_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      client_assignments: {
        Row: {
          client_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          updated_at: string;
          user_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          updated_at?: string;
          user_id: string;
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          updated_at?: string;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'client_assignments_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'client_assignments_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      client_renewals: {
        Row: {
          client_id: string;
          created_at: string;
          decided_by: string | null;
          id: string;
          monthly_value_minor: number | null;
          new_date: string | null;
          note: string;
          outcome: Database['public']['Enums']['renewal_outcome'];
          previous_date: string | null;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          decided_by?: string | null;
          id?: string;
          monthly_value_minor?: number | null;
          new_date?: string | null;
          note?: string;
          outcome: Database['public']['Enums']['renewal_outcome'];
          previous_date?: string | null;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          decided_by?: string | null;
          id?: string;
          monthly_value_minor?: number | null;
          new_date?: string | null;
          note?: string;
          outcome?: Database['public']['Enums']['renewal_outcome'];
          previous_date?: string | null;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'client_renewals_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'client_renewals_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      client_reports: {
        Row: {
          client_id: string;
          created_at: string;
          created_by: string | null;
          data: NonNullable<Json>;
          generated_at: string;
          id: string;
          period_end: string;
          period_start: string;
          sent_at: string | null;
          sent_by: string | null;
          status: Database['public']['Enums']['report_status'];
          summary: string;
          title: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          data?: NonNullable<Json>;
          generated_at?: string;
          id?: string;
          period_end: string;
          period_start: string;
          sent_at?: string | null;
          sent_by?: string | null;
          status?: Database['public']['Enums']['report_status'];
          summary?: string;
          title: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          data?: NonNullable<Json>;
          generated_at?: string;
          id?: string;
          period_end?: string;
          period_start?: string;
          sent_at?: string | null;
          sent_by?: string | null;
          status?: Database['public']['Enums']['report_status'];
          summary?: string;
          title?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'client_reports_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'client_reports_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      client_tags: {
        Row: {
          client_id: string;
          created_at: string;
          created_by: string | null;
          tag_id: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          tag_id: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          tag_id?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'client_tags_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'client_tags_tag_id_fkey';
            columns: ['tag_id'];
            isOneToOne: false;
            referencedRelation: 'tags';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'client_tags_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      clients: {
        Row: {
          created_at: string;
          created_by: string | null;
          currency: string;
          decision_maker_contact_id: string | null;
          deleted_at: string | null;
          id: string;
          industry: string | null;
          monthly_reports: boolean;
          monthly_value_minor: number;
          name: string;
          renewal_date: string | null;
          search_vector: unknown;
          status: Database['public']['Enums']['client_status'];
          updated_at: string;
          website: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          decision_maker_contact_id?: string | null;
          deleted_at?: string | null;
          id?: string;
          industry?: string | null;
          monthly_reports?: boolean;
          monthly_value_minor?: number;
          name: string;
          renewal_date?: string | null;
          search_vector?: never;
          status?: Database['public']['Enums']['client_status'];
          updated_at?: string;
          website?: string | null;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          decision_maker_contact_id?: string | null;
          deleted_at?: string | null;
          id?: string;
          industry?: string | null;
          monthly_reports?: boolean;
          monthly_value_minor?: number;
          name?: string;
          renewal_date?: string | null;
          search_vector?: never;
          status?: Database['public']['Enums']['client_status'];
          updated_at?: string;
          website?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'clients_decision_maker_fk';
            columns: ['decision_maker_contact_id'];
            isOneToOne: false;
            referencedRelation: 'contacts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'clients_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      contacts: {
        Row: {
          client_id: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          email: string | null;
          full_name: string;
          id: string;
          is_billing: boolean;
          phone: string | null;
          search_vector: unknown;
          title: string | null;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          email?: string | null;
          full_name: string;
          id?: string;
          is_billing?: boolean;
          phone?: string | null;
          search_vector?: never;
          title?: string | null;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          email?: string | null;
          full_name?: string;
          id?: string;
          is_billing?: boolean;
          phone?: string | null;
          search_vector?: never;
          title?: string | null;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'contacts_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'contacts_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      contracts: {
        Row: {
          body_sha256: string;
          body_snapshot: NonNullable<Json>;
          client_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          locked_at: string | null;
          number: string;
          proposal_id: string | null;
          sent_at: string | null;
          signed_pdf_file_id: string | null;
          signed_pdf_path: string | null;
          status: Database['public']['Enums']['contract_status'];
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          body_sha256: string;
          body_snapshot: NonNullable<Json>;
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          locked_at?: string | null;
          number: string;
          proposal_id?: string | null;
          sent_at?: string | null;
          signed_pdf_file_id?: string | null;
          signed_pdf_path?: string | null;
          status?: Database['public']['Enums']['contract_status'];
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          body_sha256?: string;
          body_snapshot?: NonNullable<Json>;
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          locked_at?: string | null;
          number?: string;
          proposal_id?: string | null;
          sent_at?: string | null;
          signed_pdf_file_id?: string | null;
          signed_pdf_path?: string | null;
          status?: Database['public']['Enums']['contract_status'];
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'contracts_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'contracts_proposal_id_fkey';
            columns: ['proposal_id'];
            isOneToOne: false;
            referencedRelation: 'proposals';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'contracts_signed_pdf_file_id_fkey';
            columns: ['signed_pdf_file_id'];
            isOneToOne: false;
            referencedRelation: 'files';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'contracts_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      data_exports: {
        Row: {
          attempts: number;
          created_at: string;
          error: string | null;
          expires_at: string | null;
          id: string;
          requested_by: string | null;
          size_bytes: number | null;
          status: Database['public']['Enums']['export_status'];
          storage_path: string | null;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          created_at?: string;
          error?: string | null;
          expires_at?: string | null;
          id?: string;
          requested_by?: string | null;
          size_bytes?: number | null;
          status?: Database['public']['Enums']['export_status'];
          storage_path?: string | null;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          attempts?: number;
          created_at?: string;
          error?: string | null;
          expires_at?: string | null;
          id?: string;
          requested_by?: string | null;
          size_bytes?: number | null;
          status?: Database['public']['Enums']['export_status'];
          storage_path?: string | null;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'data_exports_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      deliverable_reviews: {
        Row: {
          client_id: string;
          created_at: string;
          decision: Database['public']['Enums']['qc_decision'];
          deliverable_id: string;
          id: string;
          notes: string | null;
          reviewer_id: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          decision: Database['public']['Enums']['qc_decision'];
          deliverable_id: string;
          id?: string;
          notes?: string | null;
          reviewer_id: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          decision?: Database['public']['Enums']['qc_decision'];
          deliverable_id?: string;
          id?: string;
          notes?: string | null;
          reviewer_id?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'deliverable_reviews_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'deliverable_reviews_deliverable_id_fkey';
            columns: ['deliverable_id'];
            isOneToOne: false;
            referencedRelation: 'deliverables';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'deliverable_reviews_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      deliverables: {
        Row: {
          client_id: string;
          created_at: string;
          created_by: string | null;
          description: string | null;
          file_id: string | null;
          id: string;
          project_id: string;
          qc_at: string | null;
          qc_by: string | null;
          revisions_used: number;
          shared_at: string | null;
          shared_by: string | null;
          status: Database['public']['Enums']['deliverable_status'];
          task_id: string | null;
          title: string;
          updated_at: string;
          url: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          file_id?: string | null;
          id?: string;
          project_id: string;
          qc_at?: string | null;
          qc_by?: string | null;
          revisions_used?: number;
          shared_at?: string | null;
          shared_by?: string | null;
          status?: Database['public']['Enums']['deliverable_status'];
          task_id?: string | null;
          title: string;
          updated_at?: string;
          url?: string | null;
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          file_id?: string | null;
          id?: string;
          project_id?: string;
          qc_at?: string | null;
          qc_by?: string | null;
          revisions_used?: number;
          shared_at?: string | null;
          shared_by?: string | null;
          status?: Database['public']['Enums']['deliverable_status'];
          task_id?: string | null;
          title?: string;
          updated_at?: string;
          url?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'deliverables_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'deliverables_file_id_fkey';
            columns: ['file_id'];
            isOneToOne: false;
            referencedRelation: 'files';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'deliverables_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'deliverables_task_id_fkey';
            columns: ['task_id'];
            isOneToOne: false;
            referencedRelation: 'tasks';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'deliverables_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      email_outbox: {
        Row: {
          attempts: number;
          created_at: string;
          data: NonNullable<Json>;
          html: string | null;
          id: string;
          idempotency_key: string;
          last_error: string | null;
          next_attempt_at: string;
          provider_message_id: string | null;
          sent_at: string | null;
          status: Database['public']['Enums']['email_status'];
          subject: string;
          tag: string | null;
          template: string | null;
          text: string | null;
          to_email: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          created_at?: string;
          data?: NonNullable<Json>;
          html?: string | null;
          id?: string;
          idempotency_key: string;
          last_error?: string | null;
          next_attempt_at?: string;
          provider_message_id?: string | null;
          sent_at?: string | null;
          status?: Database['public']['Enums']['email_status'];
          subject: string;
          tag?: string | null;
          template?: string | null;
          text?: string | null;
          to_email: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          attempts?: number;
          created_at?: string;
          data?: NonNullable<Json>;
          html?: string | null;
          id?: string;
          idempotency_key?: string;
          last_error?: string | null;
          next_attempt_at?: string;
          provider_message_id?: string | null;
          sent_at?: string | null;
          status?: Database['public']['Enums']['email_status'];
          subject?: string;
          tag?: string | null;
          template?: string | null;
          text?: string | null;
          to_email?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'email_outbox_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      feedback_requests: {
        Row: {
          client_id: string;
          comment: string | null;
          created_at: string;
          id: string;
          question: string;
          requested_by: string | null;
          responded_at: string | null;
          responded_by: string | null;
          score: number | null;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          comment?: string | null;
          created_at?: string;
          id?: string;
          question?: string;
          requested_by?: string | null;
          responded_at?: string | null;
          responded_by?: string | null;
          score?: number | null;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          comment?: string | null;
          created_at?: string;
          id?: string;
          question?: string;
          requested_by?: string | null;
          responded_at?: string | null;
          responded_by?: string | null;
          score?: number | null;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'feedback_requests_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'feedback_requests_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      file_requests: {
        Row: {
          client_id: string;
          created_at: string;
          description: string | null;
          due_date: string | null;
          fulfilled_at: string | null;
          fulfilled_file_id: string | null;
          id: string;
          requested_by: string | null;
          status: Database['public']['Enums']['file_request_status'];
          title: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          description?: string | null;
          due_date?: string | null;
          fulfilled_at?: string | null;
          fulfilled_file_id?: string | null;
          id?: string;
          requested_by?: string | null;
          status?: Database['public']['Enums']['file_request_status'];
          title: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          description?: string | null;
          due_date?: string | null;
          fulfilled_at?: string | null;
          fulfilled_file_id?: string | null;
          id?: string;
          requested_by?: string | null;
          status?: Database['public']['Enums']['file_request_status'];
          title?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'file_requests_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'file_requests_fulfilled_file_id_fkey';
            columns: ['fulfilled_file_id'];
            isOneToOne: false;
            referencedRelation: 'files';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'file_requests_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      files: {
        Row: {
          client_id: string;
          created_at: string;
          deleted_at: string | null;
          id: string;
          mime_type: string;
          name: string;
          project_id: string | null;
          sha256: string | null;
          size_bytes: number;
          storage_path: string;
          task_id: string | null;
          updated_at: string;
          uploaded_by: string | null;
          uploaded_by_kind: Database['public']['Enums']['actor_kind'];
          visibility: Database['public']['Enums']['visibility'];
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          mime_type: string;
          name: string;
          project_id?: string | null;
          sha256?: string | null;
          size_bytes: number;
          storage_path: string;
          task_id?: string | null;
          updated_at?: string;
          uploaded_by?: string | null;
          uploaded_by_kind?: Database['public']['Enums']['actor_kind'];
          visibility?: Database['public']['Enums']['visibility'];
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          mime_type?: string;
          name?: string;
          project_id?: string | null;
          sha256?: string | null;
          size_bytes?: number;
          storage_path?: string;
          task_id?: string | null;
          updated_at?: string;
          uploaded_by?: string | null;
          uploaded_by_kind?: Database['public']['Enums']['actor_kind'];
          visibility?: Database['public']['Enums']['visibility'];
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'files_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'files_project_fk';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'files_task_id_fkey';
            columns: ['task_id'];
            isOneToOne: false;
            referencedRelation: 'tasks';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'files_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      form_responses: {
        Row: {
          answers: NonNullable<Json>;
          client_id: string;
          contact_id: string | null;
          created_at: string;
          created_by: string | null;
          form_id: string;
          form_version: number;
          id: string;
          status: Database['public']['Enums']['form_response_status'];
          submitted_at: string | null;
          submitted_by: string | null;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          answers?: NonNullable<Json>;
          client_id: string;
          contact_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          form_id: string;
          form_version: number;
          id?: string;
          status?: Database['public']['Enums']['form_response_status'];
          submitted_at?: string | null;
          submitted_by?: string | null;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          answers?: NonNullable<Json>;
          client_id?: string;
          contact_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          form_id?: string;
          form_version?: number;
          id?: string;
          status?: Database['public']['Enums']['form_response_status'];
          submitted_at?: string | null;
          submitted_by?: string | null;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'form_responses_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'form_responses_contact_id_fkey';
            columns: ['contact_id'];
            isOneToOne: false;
            referencedRelation: 'contacts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'form_responses_form_id_fkey';
            columns: ['form_id'];
            isOneToOne: false;
            referencedRelation: 'intake_forms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'form_responses_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      intake_form_fields: {
        Row: {
          created_at: string;
          form_id: string;
          help_text: string | null;
          id: string;
          label: string;
          options: NonNullable<Json>;
          position: number;
          required: boolean;
          type: Database['public']['Enums']['intake_field_type'];
          updated_at: string;
          version: number;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          form_id: string;
          help_text?: string | null;
          id?: string;
          label: string;
          options?: NonNullable<Json>;
          position?: number;
          required?: boolean;
          type: Database['public']['Enums']['intake_field_type'];
          updated_at?: string;
          version: number;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          form_id?: string;
          help_text?: string | null;
          id?: string;
          label?: string;
          options?: NonNullable<Json>;
          position?: number;
          required?: boolean;
          type?: Database['public']['Enums']['intake_field_type'];
          updated_at?: string;
          version?: number;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'intake_form_fields_form_id_fkey';
            columns: ['form_id'];
            isOneToOne: false;
            referencedRelation: 'intake_forms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'intake_form_fields_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      intake_forms: {
        Row: {
          archived_at: string | null;
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          name: string;
          updated_at: string;
          version: number;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          name: string;
          updated_at?: string;
          version?: number;
          workspace_id: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          name?: string;
          updated_at?: string;
          version?: number;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'intake_forms_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      internal_notes: {
        Row: {
          author_id: string | null;
          body: string;
          client_id: string;
          created_at: string;
          id: string;
          pinned: boolean;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          body: string;
          client_id: string;
          created_at?: string;
          id?: string;
          pinned?: boolean;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          author_id?: string | null;
          body?: string;
          client_id?: string;
          created_at?: string;
          id?: string;
          pinned?: boolean;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'internal_notes_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'internal_notes_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      invitations: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          revoked_at: string | null;
          role: Database['public']['Enums']['member_role'];
          token_hash: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          email: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          revoked_at?: string | null;
          role?: Database['public']['Enums']['member_role'];
          token_hash: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          revoked_at?: string | null;
          role?: Database['public']['Enums']['member_role'];
          token_hash?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'invitations_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      invoice_items: {
        Row: {
          amount_minor: number;
          change_request_id: string | null;
          client_id: string;
          created_at: string;
          description: string;
          id: string;
          invoice_id: string;
          position: number;
          quantity: number;
          unit_price_minor: number;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_minor: number;
          change_request_id?: string | null;
          client_id: string;
          created_at?: string;
          description: string;
          id?: string;
          invoice_id: string;
          position?: number;
          quantity?: number;
          unit_price_minor: number;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          amount_minor?: number;
          change_request_id?: string | null;
          client_id?: string;
          created_at?: string;
          description?: string;
          id?: string;
          invoice_id?: string;
          position?: number;
          quantity?: number;
          unit_price_minor?: number;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'invoice_items_change_request_id_fkey';
            columns: ['change_request_id'];
            isOneToOne: false;
            referencedRelation: 'change_requests';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoice_items_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoice_items_invoice_id_fkey';
            columns: ['invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoices';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoice_items_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      invoice_schedules: {
        Row: {
          active: boolean;
          anchor_day: number;
          auto_send: boolean;
          client_id: string;
          created_at: string;
          created_by: string | null;
          currency: string;
          end_date: string | null;
          id: string;
          interval: Database['public']['Enums']['recurring_interval'];
          items: NonNullable<Json>;
          net_days: number;
          next_run_date: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          anchor_day: number;
          auto_send?: boolean;
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          end_date?: string | null;
          id?: string;
          interval: Database['public']['Enums']['recurring_interval'];
          items?: NonNullable<Json>;
          net_days?: number;
          next_run_date: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          active?: boolean;
          anchor_day?: number;
          auto_send?: boolean;
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          end_date?: string | null;
          id?: string;
          interval?: Database['public']['Enums']['recurring_interval'];
          items?: NonNullable<Json>;
          net_days?: number;
          next_run_date?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'invoice_schedules_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoice_schedules_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      invoices: {
        Row: {
          amount_paid_minor: number;
          client_id: string;
          created_at: string;
          created_by: string | null;
          currency: string;
          due_date: string;
          id: string;
          issue_date: string;
          notes: string | null;
          number: string;
          pdf_file_id: string | null;
          proposal_id: string | null;
          schedule_id: string | null;
          sent_at: string | null;
          status: Database['public']['Enums']['invoice_status'];
          subtotal_minor: number;
          tax_minor: number;
          tax_rate_bps: number;
          total_minor: number;
          updated_at: string;
          voided_at: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_paid_minor?: number;
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          due_date: string;
          id?: string;
          issue_date?: string;
          notes?: string | null;
          number: string;
          pdf_file_id?: string | null;
          proposal_id?: string | null;
          schedule_id?: string | null;
          sent_at?: string | null;
          status?: Database['public']['Enums']['invoice_status'];
          subtotal_minor?: number;
          tax_minor?: number;
          tax_rate_bps?: number;
          total_minor?: number;
          updated_at?: string;
          voided_at?: string | null;
          workspace_id: string;
        };
        Update: {
          amount_paid_minor?: number;
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          due_date?: string;
          id?: string;
          issue_date?: string;
          notes?: string | null;
          number?: string;
          pdf_file_id?: string | null;
          proposal_id?: string | null;
          schedule_id?: string | null;
          sent_at?: string | null;
          status?: Database['public']['Enums']['invoice_status'];
          subtotal_minor?: number;
          tax_minor?: number;
          tax_rate_bps?: number;
          total_minor?: number;
          updated_at?: string;
          voided_at?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'invoices_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoices_pdf_file_id_fkey';
            columns: ['pdf_file_id'];
            isOneToOne: false;
            referencedRelation: 'files';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoices_proposal_id_fkey';
            columns: ['proposal_id'];
            isOneToOne: false;
            referencedRelation: 'proposals';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoices_schedule_id_fkey';
            columns: ['schedule_id'];
            isOneToOne: false;
            referencedRelation: 'invoice_schedules';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoices_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      jobs_runs: {
        Row: {
          created_at: string;
          error: string | null;
          finished_at: string | null;
          id: string;
          job: string;
          processed: number;
          started_at: string;
          status: Database['public']['Enums']['job_status'];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          error?: string | null;
          finished_at?: string | null;
          id?: string;
          job: string;
          processed?: number;
          started_at?: string;
          status?: Database['public']['Enums']['job_status'];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          error?: string | null;
          finished_at?: string | null;
          id?: string;
          job?: string;
          processed?: number;
          started_at?: string;
          status?: Database['public']['Enums']['job_status'];
          updated_at?: string;
        };
        Relationships: [];
      };
      member_rates: {
        Row: {
          cost_rate_minor: number;
          created_at: string;
          currency: string;
          id: string;
          updated_at: string;
          user_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          cost_rate_minor: number;
          created_at?: string;
          currency?: string;
          id?: string;
          updated_at?: string;
          user_id: string;
          workspace_id: string;
        };
        Update: {
          cost_rate_minor?: number;
          created_at?: string;
          currency?: string;
          id?: string;
          updated_at?: string;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'member_rates_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      memberships: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          role: Database['public']['Enums']['member_role'];
          updated_at: string;
          user_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          role?: Database['public']['Enums']['member_role'];
          updated_at?: string;
          user_id: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          role?: Database['public']['Enums']['member_role'];
          updated_at?: string;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'memberships_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      messages: {
        Row: {
          author_id: string | null;
          author_kind: Database['public']['Enums']['actor_kind'];
          body: string;
          client_id: string;
          created_at: string;
          edited_at: string | null;
          id: string;
          parent_id: string | null;
          project_id: string | null;
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          author_kind?: Database['public']['Enums']['actor_kind'];
          body: string;
          client_id: string;
          created_at?: string;
          edited_at?: string | null;
          id?: string;
          parent_id?: string | null;
          project_id?: string | null;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
          workspace_id: string;
        };
        Update: {
          author_id?: string | null;
          author_kind?: Database['public']['Enums']['actor_kind'];
          body?: string;
          client_id?: string;
          created_at?: string;
          edited_at?: string | null;
          id?: string;
          parent_id?: string | null;
          project_id?: string | null;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'messages_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_parent_id_fkey';
            columns: ['parent_id'];
            isOneToOne: false;
            referencedRelation: 'messages';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_project_fk';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      milestones: {
        Row: {
          client_id: string;
          completed_at: string | null;
          created_at: string;
          description: string | null;
          due_date: string | null;
          id: string;
          position: number;
          project_id: string;
          title: string;
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          completed_at?: string | null;
          created_at?: string;
          description?: string | null;
          due_date?: string | null;
          id?: string;
          position?: number;
          project_id: string;
          title: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          completed_at?: string | null;
          created_at?: string;
          description?: string | null;
          due_date?: string | null;
          id?: string;
          position?: number;
          project_id?: string;
          title?: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'milestones_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'milestones_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'milestones_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      notification_preferences: {
        Row: {
          channel: Database['public']['Enums']['notification_channel'];
          created_at: string;
          event: string;
          id: string;
          updated_at: string;
          user_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          channel: Database['public']['Enums']['notification_channel'];
          created_at?: string;
          event: string;
          id?: string;
          updated_at?: string;
          user_id: string;
          workspace_id: string;
        };
        Update: {
          channel?: Database['public']['Enums']['notification_channel'];
          created_at?: string;
          event?: string;
          id?: string;
          updated_at?: string;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notification_preferences_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      notifications: {
        Row: {
          body: string | null;
          created_at: string;
          dedupe_key: string | null;
          entity_id: string | null;
          entity_type: string | null;
          id: string;
          kind: string;
          link_path: string | null;
          read_at: string | null;
          title: string;
          updated_at: string;
          user_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          created_at?: string;
          dedupe_key?: string | null;
          entity_id?: string | null;
          entity_type?: string | null;
          id?: string;
          kind: string;
          link_path?: string | null;
          read_at?: string | null;
          title: string;
          updated_at?: string;
          user_id: string;
          workspace_id: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          dedupe_key?: string | null;
          entity_id?: string | null;
          entity_type?: string | null;
          id?: string;
          kind?: string;
          link_path?: string | null;
          read_at?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      payments: {
        Row: {
          amount_minor: number;
          client_id: string;
          created_at: string;
          currency: string;
          external_id: string | null;
          id: string;
          invoice_id: string;
          method: Database['public']['Enums']['payment_method'];
          paid_at: string;
          recorded_by: string | null;
          reference: string | null;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_minor: number;
          client_id: string;
          created_at?: string;
          currency: string;
          external_id?: string | null;
          id?: string;
          invoice_id: string;
          method?: Database['public']['Enums']['payment_method'];
          paid_at?: string;
          recorded_by?: string | null;
          reference?: string | null;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          amount_minor?: number;
          client_id?: string;
          created_at?: string;
          currency?: string;
          external_id?: string | null;
          id?: string;
          invoice_id?: string;
          method?: Database['public']['Enums']['payment_method'];
          paid_at?: string;
          recorded_by?: string | null;
          reference?: string | null;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'payments_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payments_invoice_id_fkey';
            columns: ['invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoices';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payments_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      plans: {
        Row: {
          created_at: string;
          id: string;
          max_clients: number | null;
          max_seats: number | null;
          max_storage_mb: number | null;
          name: string;
          portal: boolean;
          price_monthly_minor: number | null;
          recurring_invoices: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id: string;
          max_clients?: number | null;
          max_seats?: number | null;
          max_storage_mb?: number | null;
          name: string;
          portal?: boolean;
          price_monthly_minor?: number | null;
          recurring_invoices?: boolean;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          max_clients?: number | null;
          max_seats?: number | null;
          max_storage_mb?: number | null;
          name?: string;
          portal?: boolean;
          price_monthly_minor?: number | null;
          recurring_invoices?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      platform_admins: {
        Row: {
          created_at: string;
          created_by: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      platform_audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          details: NonNullable<Json>;
          id: string;
          updated_at: string;
          workspace_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: string;
          updated_at?: string;
          workspace_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: string;
          updated_at?: string;
          workspace_id?: string | null;
        };
        Relationships: [];
      };
      portal_access: {
        Row: {
          client_id: string;
          contact_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          invited_at: string;
          last_seen_at: string | null;
          revoked_at: string | null;
          updated_at: string;
          user_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          contact_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          invited_at?: string;
          last_seen_at?: string | null;
          revoked_at?: string | null;
          updated_at?: string;
          user_id: string;
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          contact_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          invited_at?: string;
          last_seen_at?: string | null;
          revoked_at?: string | null;
          updated_at?: string;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'portal_access_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'portal_access_contact_id_fkey';
            columns: ['contact_id'];
            isOneToOne: true;
            referencedRelation: 'contacts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'portal_access_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          email: string | null;
          full_name: string;
          id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id: string;
          updated_at?: string;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      project_templates: {
        Row: {
          body: NonNullable<Json>;
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          name: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          body?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          name: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          body?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          name?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'project_templates_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      projects: {
        Row: {
          budget_minor: number | null;
          client_id: string;
          created_at: string;
          created_by: string | null;
          currency: string;
          deleted_at: string | null;
          description: string | null;
          end_date: string | null;
          hourly_rate_minor: number | null;
          id: string;
          name: string;
          proposal_id: string | null;
          search_vector: unknown;
          start_date: string | null;
          status: Database['public']['Enums']['project_status'];
          template_id: string | null;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          budget_minor?: number | null;
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          deleted_at?: string | null;
          description?: string | null;
          end_date?: string | null;
          hourly_rate_minor?: number | null;
          id?: string;
          name: string;
          proposal_id?: string | null;
          search_vector?: never;
          start_date?: string | null;
          status?: Database['public']['Enums']['project_status'];
          template_id?: string | null;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          budget_minor?: number | null;
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          deleted_at?: string | null;
          description?: string | null;
          end_date?: string | null;
          hourly_rate_minor?: number | null;
          id?: string;
          name?: string;
          proposal_id?: string | null;
          search_vector?: never;
          start_date?: string | null;
          status?: Database['public']['Enums']['project_status'];
          template_id?: string | null;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'projects_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'projects_proposal_id_fkey';
            columns: ['proposal_id'];
            isOneToOne: false;
            referencedRelation: 'proposals';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'projects_template_id_fkey';
            columns: ['template_id'];
            isOneToOne: false;
            referencedRelation: 'project_templates';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'projects_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      proposal_items: {
        Row: {
          amount_minor: number;
          client_id: string;
          created_at: string;
          description: string;
          id: string;
          interval: Database['public']['Enums']['recurring_interval'] | null;
          kind: Database['public']['Enums']['proposal_item_kind'];
          position: number;
          proposal_id: string;
          quantity: number;
          unit_price_minor: number;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_minor: number;
          client_id: string;
          created_at?: string;
          description: string;
          id?: string;
          interval?: Database['public']['Enums']['recurring_interval'] | null;
          kind?: Database['public']['Enums']['proposal_item_kind'];
          position?: number;
          proposal_id: string;
          quantity?: number;
          unit_price_minor: number;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          amount_minor?: number;
          client_id?: string;
          created_at?: string;
          description?: string;
          id?: string;
          interval?: Database['public']['Enums']['recurring_interval'] | null;
          kind?: Database['public']['Enums']['proposal_item_kind'];
          position?: number;
          proposal_id?: string;
          quantity?: number;
          unit_price_minor?: number;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'proposal_items_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'proposal_items_proposal_id_fkey';
            columns: ['proposal_id'];
            isOneToOne: false;
            referencedRelation: 'proposals';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'proposal_items_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      proposal_templates: {
        Row: {
          body: NonNullable<Json>;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          body?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          body?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'proposal_templates_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      proposals: {
        Row: {
          accepted_at: string | null;
          client_id: string;
          client_status_on_accept: Database['public']['Enums']['client_status'] | null;
          created_at: string;
          created_by: string | null;
          currency: string;
          declined_at: string | null;
          exclusions_md: string;
          id: string;
          number: string;
          project_template_id: string | null;
          revision_limit: number;
          scope_md: string;
          sent_at: string | null;
          status: Database['public']['Enums']['proposal_status'];
          subtotal_minor: number;
          summary_md: string;
          template_id: string | null;
          terms_md: string;
          timeline_md: string;
          title: string;
          updated_at: string;
          valid_until: string | null;
          version: number;
          viewed_at: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          client_id: string;
          client_status_on_accept?: Database['public']['Enums']['client_status'] | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          declined_at?: string | null;
          exclusions_md?: string;
          id?: string;
          number: string;
          project_template_id?: string | null;
          revision_limit?: number;
          scope_md?: string;
          sent_at?: string | null;
          status?: Database['public']['Enums']['proposal_status'];
          subtotal_minor?: number;
          summary_md?: string;
          template_id?: string | null;
          terms_md?: string;
          timeline_md?: string;
          title: string;
          updated_at?: string;
          valid_until?: string | null;
          version?: number;
          viewed_at?: string | null;
          workspace_id: string;
        };
        Update: {
          accepted_at?: string | null;
          client_id?: string;
          client_status_on_accept?: Database['public']['Enums']['client_status'] | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          declined_at?: string | null;
          exclusions_md?: string;
          id?: string;
          number?: string;
          project_template_id?: string | null;
          revision_limit?: number;
          scope_md?: string;
          sent_at?: string | null;
          status?: Database['public']['Enums']['proposal_status'];
          subtotal_minor?: number;
          summary_md?: string;
          template_id?: string | null;
          terms_md?: string;
          timeline_md?: string;
          title?: string;
          updated_at?: string;
          valid_until?: string | null;
          version?: number;
          viewed_at?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'proposals_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'proposals_project_template_id_fkey';
            columns: ['project_template_id'];
            isOneToOne: false;
            referencedRelation: 'project_templates';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'proposals_template_id_fkey';
            columns: ['template_id'];
            isOneToOne: false;
            referencedRelation: 'proposal_templates';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'proposals_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      rate_limit_hits: {
        Row: {
          created_at: string;
          hit_at: string;
          id: string;
          key: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          hit_at?: string;
          id?: string;
          key: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          hit_at?: string;
          id?: string;
          key?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      referrals: {
        Row: {
          client_id: string;
          created_at: string;
          id: string;
          lead_client_id: string | null;
          note: string;
          referred_company: string | null;
          referred_email: string | null;
          referred_name: string;
          status: Database['public']['Enums']['referral_status'];
          submitted_by: string | null;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          id?: string;
          lead_client_id?: string | null;
          note?: string;
          referred_company?: string | null;
          referred_email?: string | null;
          referred_name: string;
          status?: Database['public']['Enums']['referral_status'];
          submitted_by?: string | null;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          id?: string;
          lead_client_id?: string | null;
          note?: string;
          referred_company?: string | null;
          referred_email?: string | null;
          referred_name?: string;
          status?: Database['public']['Enums']['referral_status'];
          submitted_by?: string | null;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'referrals_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'referrals_lead_client_id_fkey';
            columns: ['lead_client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'referrals_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      signatures: {
        Row: {
          body_sha256: string;
          client_id: string;
          consent_text: string;
          contract_id: string;
          created_at: string;
          id: string;
          ip: unknown;
          signed_at: string;
          signer_contact_id: string | null;
          signer_email: string;
          signer_kind: Database['public']['Enums']['signer_kind'];
          signer_name: string;
          signer_user_id: string | null;
          updated_at: string;
          user_agent: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          body_sha256: string;
          client_id: string;
          consent_text: string;
          contract_id: string;
          created_at?: string;
          id?: string;
          ip?: unknown;
          signed_at?: string;
          signer_contact_id?: string | null;
          signer_email: string;
          signer_kind: Database['public']['Enums']['signer_kind'];
          signer_name: string;
          signer_user_id?: string | null;
          updated_at?: string;
          user_agent?: string | null;
          workspace_id: string;
        };
        Update: {
          body_sha256?: string;
          client_id?: string;
          consent_text?: string;
          contract_id?: string;
          created_at?: string;
          id?: string;
          ip?: unknown;
          signed_at?: string;
          signer_contact_id?: string | null;
          signer_email?: string;
          signer_kind?: Database['public']['Enums']['signer_kind'];
          signer_name?: string;
          signer_user_id?: string | null;
          updated_at?: string;
          user_agent?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'signatures_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'signatures_contract_id_fkey';
            columns: ['contract_id'];
            isOneToOne: false;
            referencedRelation: 'contracts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'signatures_signer_contact_id_fkey';
            columns: ['signer_contact_id'];
            isOneToOne: false;
            referencedRelation: 'contacts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'signatures_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      subscriptions: {
        Row: {
          created_at: string;
          current_period_end: string | null;
          external_customer_id: string | null;
          external_subscription_id: string | null;
          id: string;
          plan_id: string;
          status: Database['public']['Enums']['subscription_status'];
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          current_period_end?: string | null;
          external_customer_id?: string | null;
          external_subscription_id?: string | null;
          id?: string;
          plan_id?: string;
          status?: Database['public']['Enums']['subscription_status'];
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          current_period_end?: string | null;
          external_customer_id?: string | null;
          external_subscription_id?: string | null;
          id?: string;
          plan_id?: string;
          status?: Database['public']['Enums']['subscription_status'];
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'subscriptions_plan_id_fkey';
            columns: ['plan_id'];
            isOneToOne: false;
            referencedRelation: 'plans';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'subscriptions_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: true;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      tags: {
        Row: {
          color: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          color?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          color?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'tags_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      task_comments: {
        Row: {
          author_id: string | null;
          body: string;
          client_id: string;
          created_at: string;
          id: string;
          task_id: string;
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          body: string;
          client_id: string;
          created_at?: string;
          id?: string;
          task_id: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
          workspace_id: string;
        };
        Update: {
          author_id?: string | null;
          body?: string;
          client_id?: string;
          created_at?: string;
          id?: string;
          task_id?: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'task_comments_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'task_comments_task_id_fkey';
            columns: ['task_id'];
            isOneToOne: false;
            referencedRelation: 'tasks';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'task_comments_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      tasks: {
        Row: {
          assignee_id: string | null;
          checklist: NonNullable<Json>;
          client_id: string;
          completed_at: string | null;
          created_at: string;
          created_by: string | null;
          description: string | null;
          due_date: string | null;
          estimate_minutes: number | null;
          id: string;
          milestone_id: string | null;
          position: number;
          priority: Database['public']['Enums']['task_priority'];
          project_id: string;
          search_vector: unknown;
          status: Database['public']['Enums']['task_status'];
          title: string;
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          assignee_id?: string | null;
          checklist?: NonNullable<Json>;
          client_id: string;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          due_date?: string | null;
          estimate_minutes?: number | null;
          id?: string;
          milestone_id?: string | null;
          position?: number;
          priority?: Database['public']['Enums']['task_priority'];
          project_id: string;
          search_vector?: never;
          status?: Database['public']['Enums']['task_status'];
          title: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
          workspace_id: string;
        };
        Update: {
          assignee_id?: string | null;
          checklist?: NonNullable<Json>;
          client_id?: string;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          due_date?: string | null;
          estimate_minutes?: number | null;
          id?: string;
          milestone_id?: string | null;
          position?: number;
          priority?: Database['public']['Enums']['task_priority'];
          project_id?: string;
          search_vector?: never;
          status?: Database['public']['Enums']['task_status'];
          title?: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'tasks_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tasks_milestone_id_fkey';
            columns: ['milestone_id'];
            isOneToOne: false;
            referencedRelation: 'milestones';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tasks_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tasks_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      time_entries: {
        Row: {
          billable: boolean;
          client_id: string;
          created_at: string;
          ended_at: string | null;
          entry_date: string;
          id: string;
          invoice_id: string | null;
          minutes: number | null;
          note: string | null;
          project_id: string;
          started_at: string | null;
          task_id: string | null;
          updated_at: string;
          user_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          billable?: boolean;
          client_id: string;
          created_at?: string;
          ended_at?: string | null;
          entry_date?: string;
          id?: string;
          invoice_id?: string | null;
          minutes?: number | null;
          note?: string | null;
          project_id: string;
          started_at?: string | null;
          task_id?: string | null;
          updated_at?: string;
          user_id?: string;
          workspace_id: string;
        };
        Update: {
          billable?: boolean;
          client_id?: string;
          created_at?: string;
          ended_at?: string | null;
          entry_date?: string;
          id?: string;
          invoice_id?: string | null;
          minutes?: number | null;
          note?: string | null;
          project_id?: string;
          started_at?: string | null;
          task_id?: string | null;
          updated_at?: string;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'time_entries_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'time_entries_invoice_id_fkey';
            columns: ['invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoices';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'time_entries_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'time_entries_task_id_fkey';
            columns: ['task_id'];
            isOneToOne: false;
            referencedRelation: 'tasks';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'time_entries_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      usage_counters: {
        Row: {
          clients: number;
          created_at: string;
          seats: number;
          storage_bytes: number;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          clients?: number;
          created_at?: string;
          seats?: number;
          storage_bytes?: number;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          clients?: number;
          created_at?: string;
          seats?: number;
          storage_bytes?: number;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'usage_counters_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: true;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      warning_dismissals: {
        Row: {
          client_id: string;
          created_at: string;
          dismissed_by: string;
          id: string;
          kind: string;
          subject_id: string;
          until: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          dismissed_by?: string;
          id?: string;
          kind: string;
          subject_id: string;
          until?: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          dismissed_by?: string;
          id?: string;
          kind?: string;
          subject_id?: string;
          until?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'warning_dismissals_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'warning_dismissals_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      warning_settings: {
        Row: {
          client_reply_days: number | null;
          created_at: string;
          late_payment_days: number | null;
          scope_budget_pct: number | null;
          scope_requests: number | null;
          team_reply_days: number | null;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_reply_days?: number | null;
          created_at?: string;
          late_payment_days?: number | null;
          scope_budget_pct?: number | null;
          scope_requests?: number | null;
          team_reply_days?: number | null;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          client_reply_days?: number | null;
          created_at?: string;
          late_payment_days?: number | null;
          scope_budget_pct?: number | null;
          scope_requests?: number | null;
          team_reply_days?: number | null;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'warning_settings_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: true;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      workspace_counters: {
        Row: {
          created_at: string;
          key: string;
          updated_at: string;
          value: number;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          key: string;
          updated_at?: string;
          value?: number;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          key?: string;
          updated_at?: string;
          value?: number;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'workspace_counters_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      workspaces: {
        Row: {
          brand_color: string | null;
          created_at: string;
          created_by: string | null;
          currency: string;
          custom_domain: string | null;
          deleted_at: string | null;
          deletion_requested_at: string | null;
          id: string;
          invoice_reminder_days: number[];
          logo_path: string | null;
          name: string;
          owner_id: string;
          require_mfa: boolean;
          slug: string;
          suspended_at: string | null;
          suspended_reason: string | null;
          timezone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          brand_color?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          custom_domain?: string | null;
          deleted_at?: string | null;
          deletion_requested_at?: string | null;
          id?: string;
          invoice_reminder_days?: number[];
          logo_path?: string | null;
          name: string;
          owner_id: string;
          require_mfa?: boolean;
          slug: string;
          suspended_at?: string | null;
          suspended_reason?: string | null;
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          brand_color?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          custom_domain?: string | null;
          deleted_at?: string | null;
          deletion_requested_at?: string | null;
          id?: string;
          invoice_reminder_days?: number[];
          logo_path?: string | null;
          name?: string;
          owner_id?: string;
          require_mfa?: boolean;
          slug?: string;
          suspended_at?: string | null;
          suspended_reason?: string | null;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_invitation: { Args: { p_token: string }; Returns: string };
      accept_proposal: { Args: { p_proposal: string }; Returns: string };
      answer_feedback: {
        Args: { p_comment: string; p_request: string; p_score: number };
        Returns: undefined;
      };
      apply_checklist_template: { Args: { p_client: string; p_template: string }; Returns: string };
      attach_contract_pdf: { Args: { p_contract: string; p_file: string }; Returns: undefined };
      bill_time: {
        Args: { p_invoice: string; p_per_task?: boolean; p_project: string; p_through: string };
        Returns: number;
      };
      cancel_workspace_deletion: { Args: { p_ws: string }; Returns: undefined };
      client_warnings: {
        Args: { p_client?: string; p_ws: string };
        Returns: {
          client_id: string;
          client_name: string;
          detail: string;
          kind: string;
          link_path: string;
          severity: string;
          since: string;
          subject_id: string;
          title: string;
        }[];
      };
      convert_referral: { Args: { p_referral: string }; Returns: string };
      create_project_from_template: {
        Args: { p_client: string; p_name: string; p_start: string; p_template: string };
        Returns: string;
      };
      create_workspace: {
        Args: { p_currency: string; p_name: string; p_slug: string; p_timezone: string };
        Returns: string;
      };
      dashboard_awaiting_client: {
        Args: { p_ws: string };
        Returns: {
          client_id: string;
          client_name: string;
          id: string;
          kind: string;
          since: string;
          title: string;
        }[];
      };
      dashboard_invoices_due: {
        Args: { p_ws: string };
        Returns: {
          client_name: string;
          currency: string;
          due_date: string;
          due_minor: number;
          id: string;
          number: string;
          status: Database['public']['Enums']['invoice_status'];
        }[];
      };
      dashboard_overdue_tasks: {
        Args: { p_mine?: boolean; p_ws: string };
        Returns: {
          assignee_id: string;
          client_name: string;
          due_date: string;
          id: string;
          project_id: string;
          project_name: string;
          title: string;
        }[];
      };
      dashboard_renewals: {
        Args: { p_ws: string };
        Returns: {
          id: string;
          monthly_value_minor: number;
          name: string;
          renewal_date: string;
        }[];
      };
      dashboard_tiles: { Args: { p_ws: string }; Returns: Json };
      decide_change_request: {
        Args: {
          p_change_request: string;
          p_comment: string;
          p_decision: Database['public']['Enums']['approval_decision'];
          p_reason?: string;
        };
        Returns: string;
      };
      decide_deliverable: {
        Args: {
          p_comment: string;
          p_decision: Database['public']['Enums']['approval_decision'];
          p_deliverable: string;
          p_reason?: string;
        };
        Returns: Json;
      };
      fulfil_file_request: { Args: { p_file: string; p_request: string }; Returns: undefined };
      generate_report: {
        Args: { p_client: string; p_end: string; p_start: string };
        Returns: string;
      };
      import_clients: { Args: { p_rows: Json; p_workspace: string }; Returns: Json };
      invitation_preview: {
        Args: { p_token: string };
        Returns: {
          email: string;
          role: Database['public']['Enums']['member_role'];
          status: string;
          workspace_name: string;
        }[];
      };
      job_apply_subscription: {
        Args: {
          p_customer?: string;
          p_period_end?: string;
          p_plan: string;
          p_status: Database['public']['Enums']['subscription_status'];
          p_subscription?: string;
          p_ws: string;
        };
        Returns: undefined;
      };
      job_claim_emails: {
        Args: { p_limit: number };
        Returns: {
          attempts: number;
          created_at: string;
          data: NonNullable<Json>;
          html: string | null;
          id: string;
          idempotency_key: string;
          last_error: string | null;
          next_attempt_at: string;
          provider_message_id: string | null;
          sent_at: string | null;
          status: Database['public']['Enums']['email_status'];
          subject: string;
          tag: string | null;
          template: string | null;
          text: string | null;
          to_email: string;
          updated_at: string;
          workspace_id: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'email_outbox';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      job_claim_exports: {
        Args: { p_limit: number };
        Returns: {
          attempts: number;
          created_at: string;
          error: string | null;
          expires_at: string | null;
          id: string;
          requested_by: string | null;
          size_bytes: number | null;
          status: Database['public']['Enums']['export_status'];
          storage_path: string | null;
          updated_at: string;
          workspace_id: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'data_exports';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      job_draft_monthly_reports: { Args: Record<PropertyKey, never>; Returns: number };
      job_generate_due_invoices: { Args: { p_limit: number }; Returns: number };
      job_mark_overdue_invoices: { Args: Record<PropertyKey, never>; Returns: number };
      job_purge_deleted: {
        Args: { p_limit: number };
        Returns: {
          storage_path: string;
        }[];
      };
      job_queue_reminders: { Args: Record<PropertyKey, never>; Returns: number };
      job_renewal_reminders: { Args: Record<PropertyKey, never>; Returns: number };
      mark_proposal_viewed: { Args: { p_proposal: string }; Returns: undefined };
      my_suspension: {
        Args: { p_slug?: string };
        Returns: {
          name: string;
          reason: string;
          slug: string;
        }[];
      };
      platform_access: { Args: Record<PropertyKey, never>; Returns: string };
      platform_audit: {
        Args: { p_limit?: number };
        Returns: {
          action: string;
          actor: string;
          at: string;
          details: Json;
          id: string;
          workspace: string;
          workspace_id: string;
        }[];
      };
      platform_overview: { Args: Record<PropertyKey, never>; Returns: Json };
      platform_set_plan: {
        Args: { p_note?: string; p_plan: string; p_ws: string };
        Returns: undefined;
      };
      platform_suspend: { Args: { p_reason: string; p_ws: string }; Returns: undefined };
      platform_unsuspend: { Args: { p_ws: string }; Returns: undefined };
      platform_users: {
        Args: { p_limit?: number; p_offset?: number; p_search?: string };
        Returns: {
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          last_sign_in_at: string;
          mfa: boolean;
          platform_admin: boolean;
          portal_clients: number;
          workspaces: number;
        }[];
      };
      platform_workspace: { Args: { p_ws: string }; Returns: Json };
      platform_workspaces: {
        Args: { p_limit?: number; p_offset?: number; p_search?: string };
        Returns: {
          clients: number;
          created_at: string;
          deletion_requested_at: string;
          id: string;
          last_activity: string;
          members: number;
          name: string;
          owner_email: string;
          plan: string;
          slug: string;
          storage_bytes: number;
          subscription_status: string;
          suspended_at: string;
        }[];
      };
      project_time_summary: {
        Args: { p_project: string };
        Returns: {
          billable_minutes: number;
          cost_minor: number;
          estimate_minutes: number;
          logged_minutes: number;
          task_id: string;
          task_title: string;
        }[];
      };
      publish_form_version: { Args: { p_fields: Json; p_form: string }; Returns: number };
      record_renewal: {
        Args: {
          p_client: string;
          p_new_date?: string;
          p_new_value?: number;
          p_note?: string;
          p_outcome: Database['public']['Enums']['renewal_outcome'];
        };
        Returns: string;
      };
      release_time: { Args: { p_invoice: string }; Returns: number };
      remove_member: {
        Args: { p_reassign_to?: string; p_user: string; p_workspace: string };
        Returns: undefined;
      };
      request_workspace_deletion: { Args: { p_confirm: string; p_ws: string }; Returns: string };
      request_workspace_export: { Args: { p_ws: string }; Returns: string };
      review_deliverable: {
        Args: {
          p_decision: Database['public']['Enums']['qc_decision'];
          p_deliverable: string;
          p_notes: string;
        };
        Returns: undefined;
      };
      save_form_response: {
        Args: { p_answers: Json; p_response: string; p_submit: boolean };
        Returns: Database['public']['Enums']['form_response_status'];
      };
      send_report: { Args: { p_report: string }; Returns: undefined };
      sign_contract: {
        Args: {
          p_consent: string;
          p_contract: string;
          p_ip: string;
          p_name: string;
          p_user_agent: string;
        };
        Returns: string;
      };
      signing_consent_text: { Args: { p_contract: string }; Returns: string };
      start_timer: { Args: { p_task: string }; Returns: string };
      stop_timer: { Args: Record<PropertyKey, never>; Returns: string };
      transfer_ownership: {
        Args: { p_new_owner: string; p_workspace: string };
        Returns: undefined;
      };
      withdraw_change_request: { Args: { p_change_request: string }; Returns: undefined };
    };
    Enums: {
      activity_kind: 'note' | 'call' | 'email' | 'meeting' | 'status_change' | 'system';
      activity_source: 'app' | 'email' | 'calendar' | 'whatsapp' | 'system';
      actor_kind: 'member' | 'client' | 'system';
      approval_decision: 'approved' | 'rejected' | 'changes_requested';
      approval_subject: 'deliverable' | 'change_request';
      change_request_status: 'open' | 'approved' | 'rejected' | 'withdrawn';
      client_status: 'lead' | 'onboarding' | 'active' | 'paused' | 'ended';
      contract_status: 'draft' | 'sent' | 'signed' | 'void';
      deliverable_status:
        'draft' | 'qc_pending' | 'qc_passed' | 'shared' | 'approved' | 'changes_requested';
      email_status: 'queued' | 'sending' | 'sent' | 'failed';
      export_status: 'queued' | 'running' | 'ready' | 'failed' | 'expired';
      file_request_status: 'open' | 'fulfilled' | 'cancelled';
      form_response_status: 'draft' | 'submitted';
      intake_field_type:
        | 'text'
        | 'long_text'
        | 'email'
        | 'url'
        | 'number'
        | 'date'
        | 'single_select'
        | 'multi_select'
        | 'checkbox'
        | 'file_upload'
        | 'section_header';
      invoice_status: 'draft' | 'sent' | 'partial' | 'paid' | 'overdue' | 'void';
      job_status: 'running' | 'succeeded' | 'failed';
      member_role: 'owner' | 'admin' | 'member';
      notification_channel: 'in_app' | 'email' | 'off';
      payment_method: 'manual' | 'stripe' | 'bank' | 'other';
      project_status: 'planned' | 'active' | 'on_hold' | 'completed' | 'cancelled';
      proposal_item_kind: 'one_time' | 'recurring';
      proposal_status: 'draft' | 'sent' | 'viewed' | 'accepted' | 'declined' | 'expired';
      qc_decision: 'pass' | 'fail';
      recurring_interval: 'monthly' | 'quarterly' | 'yearly';
      referral_status: 'new' | 'contacted' | 'won' | 'lost';
      renewal_outcome: 'renewed' | 'ended';
      report_status: 'draft' | 'sent';
      requester_kind: 'team' | 'client';
      signer_kind: 'client' | 'agency';
      subscription_status: 'trialing' | 'active' | 'past_due' | 'canceled';
      task_priority: 'low' | 'medium' | 'high' | 'urgent';
      task_status: 'todo' | 'in_progress' | 'in_review' | 'done' | 'blocked';
      visibility: 'internal' | 'client';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      activity_kind: ['note', 'call', 'email', 'meeting', 'status_change', 'system'],
      activity_source: ['app', 'email', 'calendar', 'whatsapp', 'system'],
      actor_kind: ['member', 'client', 'system'],
      approval_decision: ['approved', 'rejected', 'changes_requested'],
      approval_subject: ['deliverable', 'change_request'],
      change_request_status: ['open', 'approved', 'rejected', 'withdrawn'],
      client_status: ['lead', 'onboarding', 'active', 'paused', 'ended'],
      contract_status: ['draft', 'sent', 'signed', 'void'],
      deliverable_status: [
        'draft',
        'qc_pending',
        'qc_passed',
        'shared',
        'approved',
        'changes_requested',
      ],
      email_status: ['queued', 'sending', 'sent', 'failed'],
      export_status: ['queued', 'running', 'ready', 'failed', 'expired'],
      file_request_status: ['open', 'fulfilled', 'cancelled'],
      form_response_status: ['draft', 'submitted'],
      intake_field_type: [
        'text',
        'long_text',
        'email',
        'url',
        'number',
        'date',
        'single_select',
        'multi_select',
        'checkbox',
        'file_upload',
        'section_header',
      ],
      invoice_status: ['draft', 'sent', 'partial', 'paid', 'overdue', 'void'],
      job_status: ['running', 'succeeded', 'failed'],
      member_role: ['owner', 'admin', 'member'],
      notification_channel: ['in_app', 'email', 'off'],
      payment_method: ['manual', 'stripe', 'bank', 'other'],
      project_status: ['planned', 'active', 'on_hold', 'completed', 'cancelled'],
      proposal_item_kind: ['one_time', 'recurring'],
      proposal_status: ['draft', 'sent', 'viewed', 'accepted', 'declined', 'expired'],
      qc_decision: ['pass', 'fail'],
      recurring_interval: ['monthly', 'quarterly', 'yearly'],
      referral_status: ['new', 'contacted', 'won', 'lost'],
      renewal_outcome: ['renewed', 'ended'],
      report_status: ['draft', 'sent'],
      requester_kind: ['team', 'client'],
      signer_kind: ['client', 'agency'],
      subscription_status: ['trialing', 'active', 'past_due', 'canceled'],
      task_priority: ['low', 'medium', 'high', 'urgent'],
      task_status: ['todo', 'in_progress', 'in_review', 'done', 'blocked'],
      visibility: ['internal', 'client'],
    },
  },
} as const;
