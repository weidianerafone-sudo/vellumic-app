// Generated from the Supabase schema (project mpnoaicaydndqtsoemsq).
// Regenerate after changing tables, e.g. with the Supabase MCP "generate_typescript_types"
// or `npx supabase gen types typescript --project-id mpnoaicaydndqtsoemsq`.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Category = "work" | "personal" | "study" | "health";
type ArchiveType = "moment" | "project" | "finding";

export type Database = {
  __InternalSupabase: { PostgrestVersion: "17.1" };
  public: {
    Tables: {
      archive_items: {
        Row: {
          category: Category;
          created_at: string;
          date: string;
          description: string | null;
          id: string;
          image_path: string | null;
          pinned: boolean;
          tags: string[];
          title: string;
          type: ArchiveType;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          category?: Category;
          created_at?: string;
          date: string;
          description?: string | null;
          id?: string;
          image_path?: string | null;
          pinned?: boolean;
          tags?: string[];
          title: string;
          type: ArchiveType;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          category?: Category;
          created_at?: string;
          date?: string;
          description?: string | null;
          id?: string;
          image_path?: string | null;
          pinned?: boolean;
          tags?: string[];
          title?: string;
          type?: ArchiveType;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      calendar_feeds: {
        Row: { user_id: string; token_hash: string; created_at: string; last_used_at: string | null };
        Insert: { user_id?: string; token_hash: string; created_at?: string; last_used_at?: string | null };
        Update: { user_id?: string; token_hash?: string; created_at?: string; last_used_at?: string | null };
        Relationships: [];
      };
      client_errors: {
        Row: {
          created_at: string;
          id: number;
          message: string;
          stack: string | null;
          url: string | null;
          user_agent: string | null;
          user_id: string;
        };
        Insert: {
          message: string;
          stack?: string | null;
          url?: string | null;
          user_agent?: string | null;
        };
        Update: { [_ in never]: never };
        Relationships: [];
      };
      journal_entries: {
        Row: {
          content: string | null;
          created_at: string;
          date: string;
          id: string;
          image_path: string | null;
          mood: number | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          content?: string | null;
          created_at?: string;
          date: string;
          id?: string;
          image_path?: string | null;
          mood?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          content?: string | null;
          created_at?: string;
          date?: string;
          id?: string;
          image_path?: string | null;
          mood?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      lab_experiments: {
        Row: {
          archive_item_id: string | null;
          created_at: string;
          days: number;
          ended_on: string | null;
          id: string;
          metric: string;
          source: string | null;
          start_date: string;
          status: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          archive_item_id?: string | null;
          created_at?: string;
          days: number;
          ended_on?: string | null;
          id?: string;
          metric: string;
          source?: string | null;
          start_date: string;
          status?: string;
          title: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          archive_item_id?: string | null;
          created_at?: string;
          days?: number;
          ended_on?: string | null;
          id?: string;
          metric?: string;
          source?: string | null;
          start_date?: string;
          status?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lab_experiments_archive_item_id_fkey";
            columns: ["archive_item_id"];
            isOneToOne: false;
            referencedRelation: "archive_items";
            referencedColumns: ["id"];
          },
        ];
      };
      lab_rules: {
        Row: {
          active: boolean;
          created_at: string;
          id: string;
          kind: string;
          note: string;
          updated_at: string;
          user_id: string;
          value: number;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          id?: string;
          kind: string;
          note: string;
          updated_at?: string;
          user_id?: string;
          value: number;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          id?: string;
          kind?: string;
          note?: string;
          updated_at?: string;
          user_id?: string;
          value?: number;
        };
        Relationships: [];
      };
      log_entries: {
        Row: {
          category: Category;
          content: string;
          created_at: string;
          date: string;
          end_time: string | null;
          id: string;
          notes: string | null;
          tags: string[];
          task_id: string | null;
          time: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          category?: Category;
          content: string;
          created_at?: string;
          date: string;
          end_time?: string | null;
          id?: string;
          notes?: string | null;
          tags?: string[];
          task_id?: string | null;
          time?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          category?: Category;
          content?: string;
          created_at?: string;
          date?: string;
          end_time?: string | null;
          id?: string;
          notes?: string | null;
          tags?: string[];
          task_id?: string | null;
          time?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "log_entries_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          id: string;
          journal: boolean;
          journal_time: string;
          lang: string;
          p256dh: string;
          task_lead: number;
          tasks: boolean;
          timezone: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          journal?: boolean;
          journal_time?: string;
          lang?: string;
          p256dh: string;
          task_lead?: number;
          tasks?: boolean;
          timezone?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: Partial<Database["public"]["Tables"]["push_subscriptions"]["Insert"]>;
        Relationships: [];
      };
      summaries: {
        Row: {
          created_at: string;
          end_date: string;
          headline: string;
          highlights: string[];
          id: string;
          item_count: number;
          mood_trend: string | null;
          next_focus: string | null;
          period: string;
          start_date: string;
          summary: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          end_date: string;
          headline: string;
          highlights?: string[];
          id?: string;
          item_count?: number;
          mood_trend?: string | null;
          next_focus?: string | null;
          period: string;
          start_date: string;
          summary: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          end_date?: string;
          headline?: string;
          highlights?: string[];
          id?: string;
          item_count?: number;
          mood_trend?: string | null;
          next_focus?: string | null;
          period?: string;
          start_date?: string;
          summary?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      goals: {
        Row: {
          category: Category;
          created_at: string;
          done_at: string | null;
          id: string;
          notes: string | null;
          target_date: string | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          category?: Category;
          created_at?: string;
          done_at?: string | null;
          id?: string;
          notes?: string | null;
          target_date?: string | null;
          title: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          category?: Category;
          created_at?: string;
          done_at?: string | null;
          id?: string;
          notes?: string | null;
          target_date?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      habit_checks: {
        Row: {
          created_at: string;
          date: string;
          habit_id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          date: string;
          habit_id: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          date?: string;
          habit_id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      habits: {
        Row: {
          archived: boolean;
          category: Category;
          created_at: string;
          emoji: string | null;
          id: string;
          name: string;
          sort: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          archived?: boolean;
          category?: Category;
          created_at?: string;
          emoji?: string | null;
          id?: string;
          name: string;
          sort?: number;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          archived?: boolean;
          category?: Category;
          created_at?: string;
          emoji?: string | null;
          id?: string;
          name?: string;
          sort?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      tasks: {
        Row: {
          category: Category;
          created_at: string;
          date: string;
          done: boolean;
          end_time: string | null;
          goal_id: string | null;
          id: string;
          notes: string | null;
          priority: string | null;
          repeat: string | null;
          series_id: string | null;
          subtasks: Json;
          tags: string[];
          time: string | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          category?: Category;
          created_at?: string;
          date: string;
          done?: boolean;
          end_time?: string | null;
          goal_id?: string | null;
          id?: string;
          notes?: string | null;
          priority?: string | null;
          repeat?: string | null;
          series_id?: string | null;
          subtasks?: Json;
          tags?: string[];
          time?: string | null;
          title: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          category?: Category;
          created_at?: string;
          date?: string;
          done?: boolean;
          end_time?: string | null;
          goal_id?: string | null;
          id?: string;
          notes?: string | null;
          priority?: string | null;
          repeat?: string | null;
          series_id?: string | null;
          subtasks?: Json;
          tags?: string[];
          time?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      user_tags: {
        Row: {
          color: string | null;
          created_at: string;
          hidden: boolean;
          name: string;
          user_id: string;
        };
        Insert: {
          color?: string | null;
          created_at?: string;
          hidden?: boolean;
          name: string;
          user_id?: string;
        };
        Update: {
          color?: string | null;
          created_at?: string;
          hidden?: boolean;
          name?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      delete_my_account: { Args: Record<PropertyKey, never>; Returns: undefined };
      create_calendar_feed: { Args: Record<PropertyKey, never>; Returns: string };
      rename_tag: { Args: { p_old: string; p_new: string }; Returns: number };
      delete_tag: { Args: { p_name: string }; Returns: number };
      calendar_feed: {
        Args: { p_token: string };
        Returns: {
          id: string;
          kind: string;
          title: string;
          date: string;
          time: string | null;
          end_time: string | null;
          notes: string | null;
          category: string;
          done: boolean;
          tags: string[];
          subtasks: Json;
        }[];
      };
      save_push_subscription: {
        Args: {
          p_endpoint: string;
          p_p256dh: string;
          p_auth: string;
          p_journal: boolean;
          p_journal_time: string;
          p_tasks: boolean;
          p_task_lead: number;
          p_timezone: string;
          p_lang: string;
        };
        Returns: undefined;
      };
    };
    Enums: {
      archive_type: ArchiveType;
      category: Category;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicTables = Database["public"]["Tables"];
export type TableRow<T extends keyof PublicTables> = PublicTables[T]["Row"];
