export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      app_config: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      channel_cache: {
        Row: {
          channel_id: string
          data: NonNullable<Json>
          fetched_at: string
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          data: NonNullable<Json>
          fetched_at?: string
        }
        Update: {
          channel_id?: string
          data?: NonNullable<Json>
          fetched_at?: string
        }
        Relationships: []
      }
      opens: {
        Row: {
          item_id: string
          opened_at: string
          source_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          item_id: string
          opened_at?: string
          source_id: string
          user_id: string
        }
        Update: {
          item_id?: string
          opened_at?: string
          source_id?: string
          user_id?: string
        }
        Relationships: []
      }
      deliveries: {
        Row: {
          created_at: string
          email_status: string | null
          error: string | null
          feed_id: string | null
          finished_at: string | null
          id: string
          local_date: string
          push_sent: number
          schedule_id: string | null
          slot_time: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_status?: string | null
          error?: string | null
          feed_id?: string | null
          finished_at?: string | null
          id?: string
          local_date: string
          push_sent?: number
          schedule_id?: string | null
          slot_time: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email_status?: string | null
          error?: string | null
          feed_id?: string | null
          finished_at?: string | null
          id?: string
          local_date?: string
          push_sent?: number
          schedule_id?: string | null
          slot_time?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deliveries_feed_id_fkey"
            columns: ["feed_id"]
            isOneToOne: false
            referencedRelation: "feeds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      discovery_items: {
        Row: {
          fetched_at: string
          item_id: string
          key: string
          kind: string
          rank: number
        }
        ComputedFields: never
        Insert: {
          fetched_at?: string
          item_id: string
          key: string
          kind: string
          rank: number
        }
        Update: {
          fetched_at?: string
          item_id?: string
          key?: string
          kind?: string
          rank?: number
        }
        Relationships: [
          {
            foreignKeyName: "discovery_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      discovery_runs: {
        Row: {
          fetched_at: string
          key: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          fetched_at?: string
          key: string
          kind: string
        }
        Update: {
          fetched_at?: string
          key?: string
          kind?: string
        }
        Relationships: []
      }
      feed_items: {
        Row: {
          feed_id: string
          item_id: string
          opened_at: string | null
          page: number
          position: number
          reason: string
        }
        ComputedFields: never
        Insert: {
          feed_id: string
          item_id: string
          opened_at?: string | null
          page: number
          position: number
          reason?: string
        }
        Update: {
          feed_id?: string
          item_id?: string
          opened_at?: string | null
          page?: number
          position?: number
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "feed_items_feed_id_fkey"
            columns: ["feed_id"]
            isOneToOne: false
            referencedRelation: "feeds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      feeds: {
        Row: {
          created_at: string
          extra_count: number
          id: string
          item_count: number
          local_date: string
          page_count: number
          page_size: number
          schedule_id: string | null
          slot_time: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          extra_count?: number
          id?: string
          item_count?: number
          local_date: string
          page_count: number
          page_size: number
          schedule_id?: string | null
          slot_time: string
          user_id: string
        }
        Update: {
          created_at?: string
          extra_count?: number
          id?: string
          item_count?: number
          local_date?: string
          page_count?: number
          page_size?: number
          schedule_id?: string | null
          slot_time?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feeds_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          kind: string | null
          source_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          kind?: string | null
          source_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          kind?: string | null
          source_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          category_id: number | null
          chapters: Json | null
          description: string | null
          duration_seconds: number | null
          embeddable: boolean | null
          enrich_attempts: number
          enriched_at: string | null
          external_id: string
          first_seen_at: string
          id: string
          is_live: boolean
          is_short: boolean | null
          kind: string
          published_at: string
          rss_short: boolean
          source_id: string
          thumbnail_url: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          category_id?: number | null
          chapters?: Json | null
          description?: string | null
          duration_seconds?: number | null
          embeddable?: boolean | null
          enrich_attempts?: number
          enriched_at?: string | null
          external_id: string
          first_seen_at?: string
          id?: string
          is_live?: boolean
          is_short?: boolean | null
          kind?: string
          published_at: string
          rss_short?: boolean
          source_id: string
          thumbnail_url?: string | null
          title: string
        }
        Update: {
          category_id?: number | null
          chapters?: Json | null
          description?: string | null
          duration_seconds?: number | null
          embeddable?: boolean | null
          enrich_attempts?: number
          enriched_at?: string | null
          external_id?: string
          first_seen_at?: string
          id?: string
          is_live?: boolean
          is_short?: boolean | null
          kind?: string
          published_at?: string
          rss_short?: boolean
          source_id?: string
          thumbnail_url?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "items_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      job_runs: {
        Row: {
          detail: Json | null
          finished_at: string | null
          id: number
          job: string
          ok: boolean | null
          started_at: string
        }
        ComputedFields: never
        Insert: {
          detail?: Json | null
          finished_at?: string | null
          id?: never
          job: string
          ok?: boolean | null
          started_at?: string
        }
        Update: {
          detail?: Json | null
          finished_at?: string | null
          id?: never
          job?: string
          ok?: boolean | null
          started_at?: string
        }
        Relationships: []
      }
      leads: {
        Row: {
          approved: boolean
          created_at: string
          email: string
          id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          created_at?: string
          email: string
          id?: string
          source?: string
        }
        Update: {
          approved?: boolean
          created_at?: string
          email?: string
          id?: string
          source?: string
        }
        Relationships: []
      }
      playlist_items: {
        Row: {
          added_at: string
          channel_id: string | null
          channel_title: string
          chapters: Json | null
          description: string | null
          duration_seconds: number | null
          playlist_id: string
          published_at: string | null
          title: string
          user_id: string
          video_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          channel_id?: string | null
          channel_title?: string
          chapters?: Json | null
          description?: string | null
          duration_seconds?: number | null
          playlist_id: string
          published_at?: string | null
          title: string
          user_id: string
          video_id: string
        }
        Update: {
          added_at?: string
          channel_id?: string | null
          channel_title?: string
          chapters?: Json | null
          description?: string | null
          duration_seconds?: number | null
          playlist_id?: string
          published_at?: string | null
          title?: string
          user_id?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "playlist_items_playlist_id_fkey"
            columns: ["playlist_id"]
            isOneToOne: false
            referencedRelation: "playlists"
            referencedColumns: ["id"]
          },
        ]
      }
      playlists: {
        Row: {
          created_at: string
          id: string
          imported_at: string | null
          kind: string
          name: string
          user_id: string
          youtube_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          imported_at?: string | null
          kind?: string
          name: string
          user_id: string
          youtube_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          imported_at?: string | null
          kind?: string
          name?: string
          user_id?: string
          youtube_id?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          custom_modes: NonNullable<Json>
          daily_minutes: number | null
          discovery: string
          email_digest: boolean
          feed_mode: string
          fill_earlier: boolean
          focus_enabled: boolean
          hidden_modes: string[]
          hide_shorts: boolean
          max_items: number | null
          onboarded_at: string | null
          page_size: number
          reddit_links: boolean
          region: string
          subreddits: string[]
          suggest_per_page: number
          suggest_separate: boolean
          timezone: string
          timezone_auto: boolean
          trending: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_modes?: NonNullable<Json>
          daily_minutes?: number | null
          discovery?: string
          email_digest?: boolean
          feed_mode?: string
          fill_earlier?: boolean
          focus_enabled?: boolean
          hidden_modes?: string[]
          hide_shorts?: boolean
          max_items?: number | null
          onboarded_at?: string | null
          page_size?: number
          reddit_links?: boolean
          region?: string
          subreddits?: string[]
          suggest_per_page?: number
          suggest_separate?: boolean
          timezone?: string
          timezone_auto?: boolean
          trending?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          custom_modes?: NonNullable<Json>
          daily_minutes?: number | null
          discovery?: string
          email_digest?: boolean
          feed_mode?: string
          fill_earlier?: boolean
          focus_enabled?: boolean
          hidden_modes?: string[]
          hide_shorts?: boolean
          max_items?: number | null
          onboarded_at?: string | null
          page_size?: number
          reddit_links?: boolean
          region?: string
          subreddits?: string[]
          suggest_per_page?: number
          suggest_separate?: boolean
          timezone?: string
          timezone_auto?: boolean
          trending?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          fail_count: number
          id: string
          last_ok_at: string | null
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          fail_count?: number
          id?: string
          last_ok_at?: string | null
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          fail_count?: number
          id?: string
          last_ok_at?: string | null
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      quota_ledger: {
        Row: {
          bucket: string
          day: string
          used: number
        }
        ComputedFields: never
        Insert: {
          bucket: string
          day: string
          used?: number
        }
        Update: {
          bucket?: string
          day?: string
          used?: number
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          count: number
          key: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          key: string
          window_start: string
        }
        Update: {
          count?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      schedules: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          local_time: string
          next_due_at: string | null
          user_id: string
          weekdays: number[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          local_time: string
          next_due_at?: string | null
          user_id: string
          weekdays?: number[]
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          local_time?: string
          next_due_at?: string | null
          user_id?: string
          weekdays?: number[]
        }
        Relationships: []
      }
      search_cache: {
        Row: {
          channels: NonNullable<Json>
          fetched_at: string
          query: string
          results: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          channels?: NonNullable<Json>
          fetched_at?: string
          query: string
          results: NonNullable<Json>
        }
        Update: {
          channels?: NonNullable<Json>
          fetched_at?: string
          query?: string
          results?: NonNullable<Json>
        }
        Relationships: []
      }
      source_similar: {
        Row: {
          created_at: string
          similar_source_id: string
          source_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          similar_source_id: string
          source_id: string
        }
        Update: {
          created_at?: string
          similar_source_id?: string
          source_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "source_similar_similar_source_id_fkey"
            columns: ["similar_source_id"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "source_similar_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      sources: {
        Row: {
          backfilled_at: string | null
          created_at: string
          external_id: string
          fail_count: number
          handle: string | null
          id: string
          kind: string
          last_fetched_at: string | null
          last_status: number | null
          next_fetch_at: string
          refreshed_at: string
          similar_checked_at: string | null
          thumbnail_url: string | null
          title: string
          topics: string[] | null
          uploads_playlist_id: string | null
        }
        ComputedFields: never
        Insert: {
          backfilled_at?: string | null
          created_at?: string
          external_id: string
          fail_count?: number
          handle?: string | null
          id?: string
          kind?: string
          last_fetched_at?: string | null
          last_status?: number | null
          next_fetch_at?: string
          refreshed_at?: string
          similar_checked_at?: string | null
          thumbnail_url?: string | null
          title: string
          topics?: string[] | null
          uploads_playlist_id?: string | null
        }
        Update: {
          backfilled_at?: string | null
          created_at?: string
          external_id?: string
          fail_count?: number
          handle?: string | null
          id?: string
          kind?: string
          last_fetched_at?: string | null
          last_status?: number | null
          next_fetch_at?: string
          refreshed_at?: string
          similar_checked_at?: string | null
          thumbnail_url?: string | null
          title?: string
          topics?: string[] | null
          uploads_playlist_id?: string | null
        }
        Relationships: []
      }
      topics: {
        Row: {
          active: boolean
          id: string
          label: string
          query: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          id: string
          label: string
          query: string
          sort?: number
        }
        Update: {
          active?: boolean
          id?: string
          label?: string
          query?: string
          sort?: number
        }
        Relationships: []
      }
      usage_days: {
        Row: {
          last_flush_at: string
          local_date: string
          seconds: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_flush_at?: string
          local_date: string
          seconds?: number
          user_id: string
        }
        Update: {
          last_flush_at?: string
          local_date?: string
          seconds?: number
          user_id?: string
        }
        Relationships: []
      }
      usage_sessions: {
        Row: {
          id: number
          last_at: string
          seconds: number
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: never
          last_at?: string
          seconds?: number
          started_at?: string
          user_id: string
        }
        Update: {
          id?: never
          last_at?: string
          seconds?: number
          started_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_topics: {
        Row: {
          topic_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          topic_id: string
          user_id: string
        }
        Update: {
          topic_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_topics_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_usage: { Args: { p_seconds: number }; Returns: number }
      create_feed: {
        Args: {
          p_entries: Json
          p_local_date: string
          p_page_size: number
          p_schedule: string
          p_slot_time: string
          p_user: string
        }
        Returns: string
      }
      digest_candidates: {
        Args: { p_since: string; p_user: string }
        Returns: {
          category_id: number
          duration_seconds: number
          embeddable: boolean
          id: string
          is_live: boolean
          is_short: boolean
          published_at: string
          follow_kind: string | null
          main_category: number | null
          reason: string
          rss_short: boolean
          seen: string
          source_id: string
          source_topics: string[] | null
          title: string
        }[]
      }
      channel_opens: {
        Args: { p_since: string; p_user: string }
        Returns: {
          opens: number
          source_id: string
        }[]
      }
      my_channels: {
        Args: Record<PropertyKey, never>
        Returns: {
          handle: string | null
          id: string
          kind: string | null
          main_category: number | null
          title: string
          topics: string[] | null
        }[]
      }
      hit_rate_limit: {
        Args: { p_key: string; p_max: number; p_window_seconds: number }
        Returns: boolean
      }
      hook_before_user_created: { Args: { event: Json }; Returns: Json }
      reserve_quota: {
        Args: { p_bucket: string; p_cap: number; p_n: number }
        Returns: boolean
      }
      run_retention: { Args: Record<PropertyKey, never>; Returns: undefined }
      sources_due: {
        Args: { p_limit: number }
        Returns: {
          backfilled_at: string | null
          created_at: string
          external_id: string
          fail_count: number
          handle: string | null
          id: string
          kind: string
          last_fetched_at: string | null
          last_status: number | null
          next_fetch_at: string
          refreshed_at: string
          similar_checked_at: string | null
          thumbnail_url: string | null
          title: string
          uploads_playlist_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "sources"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      sources_to_backfill: {
        Args: { p_limit: number }
        Returns: {
          backfilled_at: string | null
          created_at: string
          external_id: string
          fail_count: number
          handle: string | null
          id: string
          kind: string
          last_fetched_at: string | null
          last_status: number | null
          next_fetch_at: string
          refreshed_at: string
          similar_checked_at: string | null
          thumbnail_url: string | null
          title: string
          uploads_playlist_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "sources"
          isOneToOne: false
          isSetofReturn: true
        }
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
