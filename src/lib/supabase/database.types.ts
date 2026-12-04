// Generated from the Supabase schema (project mpnoaicaydndqtsoemsq).
// Regenerate after changing tables, e.g. with the Supabase MCP "generate_typescript_types"
// or `npx supabase gen types typescript --project-id mpnoaicaydndqtsoemsq`.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Category = "work" | "personal" | "study" | "health";
type ArchiveType = "moment" | "project" | "finding";

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      archive_items: {
        Row: {
          tags: string[];
          category: Category;
          created_at: string;
          date: string;
          description: string | null;
          id: string;
          pinned: boolean;
          title: string;
          type: ArchiveType;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          tags?: string[];
          category?: Category;
          created_at?: string;
          date: string;
          description?: string | null;
          id?: string;
          pinned?: boolean;
          title: string;
          type: ArchiveType;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          tags?: string[];
          category?: Category;
          created_at?: string;
          date?: string;
          description?: string | null;
          id?: string;
          pinned?: boolean;
          title?: string;
          type?: ArchiveType;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      journal_entries: {
        Row: {
          content: string | null;
          created_at: string;
          date: string;
          id: string;
          mood: number | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          content?: string | null;
          created_at?: string;
          date: string;
          id?: string;
          mood?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          content?: string | null;
          created_at?: string;
          date?: string;
          id?: string;
          mood?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      log_entries: {
        Row: {
          end_time: string | null;
          notes: string | null;
          tags: string[];
          category: Category;
          content: string;
          created_at: string;
          date: string;
          id: string;
          task_id: string | null;
          time: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          end_time?: string | null;
          notes?: string | null;
          tags?: string[];
          category?: Category;
          content: string;
          created_at?: string;
          date: string;
          id?: string;
          task_id?: string | null;
          time?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          end_time?: string | null;
          notes?: string | null;
          tags?: string[];
          category?: Category;
          content?: string;
          created_at?: string;
          date?: string;
          id?: string;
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
      tasks: {
        Row: {
          end_time: string | null;
          tags: string[];
          category: Category;
          created_at: string;
          date: string;
          done: boolean;
          id: string;
          notes: string | null;
          time: string | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          end_time?: string | null;
          tags?: string[];
          category?: Category;
          created_at?: string;
          date: string;
          done?: boolean;
          id?: string;
          notes?: string | null;
          time?: string | null;
          title: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          end_time?: string | null;
          tags?: string[];
          category?: Category;
          created_at?: string;
          date?: string;
          done?: boolean;
          id?: string;
          notes?: string | null;
          time?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: {
      archive_type: ArchiveType;
      category: Category;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicTables = Database["public"]["Tables"];
export type TableRow<T extends keyof PublicTables> = PublicTables[T]["Row"];
