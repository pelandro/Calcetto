
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"details": NonNullable<Json>,"id": number,"league_id": string,"match_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: never,"league_id": string,"match_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: never,"league_id"?: string,"match_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "league_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_log_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "members_view"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_log_league_id_fkey"
      columns: ["league_id"]
isOneToOne: false
      referencedRelation: "leagues"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_log_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id"]
    }
                  ]
                },"ballots": {
                  Row: {
                    "match_id": string,"request_id": string,"submitted_at": string,"visibility": Database["public"]['Enums']["vote_visibility"],"voter_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "match_id": string,"request_id": string,"submitted_at"?: string,"visibility"?: Database["public"]['Enums']["vote_visibility"],"voter_id": string
                  }
                  Update: {
                    "match_id"?: string,"request_id"?: string,"submitted_at"?: string,"visibility"?: Database["public"]['Enums']["vote_visibility"],"voter_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ballots_match_id_voter_id_fkey"
      columns: ["match_id","voter_id"]
isOneToOne: true
      referencedRelation: "match_participants"
      referencedColumns: ["match_id","member_id"]
    },{
      foreignKeyName: "ballots_match_id_voter_id_fkey"
      columns: ["match_id","voter_id"]
isOneToOne: true
      referencedRelation: "roster_view"
      referencedColumns: ["match_id","member_id"]
    }
                  ]
                },"client_errors": {
                  Row: {
                    "app": string | null,"created_at": string,"id": number,"message": string,"stack": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "app"?: string | null,"created_at"?: string,"id"?: never,"message": string,"stack"?: string | null,"user_id": string
                  }
                  Update: {
                    "app"?: string | null,"created_at"?: string,"id"?: never,"message"?: string,"stack"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_errors_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"date_votes": {
                  Row: {
                    "league_id": string,"match_id": string,"member_id": string,"picks": (string)[],"voted_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "league_id": string,"match_id": string,"member_id": string,"picks"?: (string)[],"voted_at"?: string
                  }
                  Update: {
                    "league_id"?: string,"match_id"?: string,"member_id"?: string,"picks"?: (string)[],"voted_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "date_votes_match_id_league_id_fkey"
      columns: ["match_id","league_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id","league_id"]
    },{
      foreignKeyName: "date_votes_member_id_league_id_fkey"
      columns: ["member_id","league_id"]
isOneToOne: false
      referencedRelation: "league_members"
      referencedColumns: ["id","league_id"]
    },{
      foreignKeyName: "date_votes_member_id_league_id_fkey"
      columns: ["member_id","league_id"]
isOneToOne: false
      referencedRelation: "members_view"
      referencedColumns: ["id","league_id"]
    }
                  ]
                },"goals": {
                  Row: {
                    "assist_id": string | null,"id": string,"match_id": string,"own_goal": boolean,"scorer_id": string,"seq": number,"team": Database["public"]['Enums']["team_side"]
                  }
                  ComputedFields: never
                  Insert: {
                    "assist_id"?: string | null,"id"?: string,"match_id": string,"own_goal"?: boolean,"scorer_id": string,"seq": number,"team": Database["public"]['Enums']["team_side"]
                  }
                  Update: {
                    "assist_id"?: string | null,"id"?: string,"match_id"?: string,"own_goal"?: boolean,"scorer_id"?: string,"seq"?: number,"team"?: Database["public"]['Enums']["team_side"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "goals_match_id_assist_id_fkey"
      columns: ["match_id","assist_id"]
isOneToOne: false
      referencedRelation: "match_participants"
      referencedColumns: ["match_id","member_id"]
    },{
      foreignKeyName: "goals_match_id_assist_id_fkey"
      columns: ["match_id","assist_id"]
isOneToOne: false
      referencedRelation: "roster_view"
      referencedColumns: ["match_id","member_id"]
    },{
      foreignKeyName: "goals_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goals_match_id_scorer_id_fkey"
      columns: ["match_id","scorer_id"]
isOneToOne: false
      referencedRelation: "match_participants"
      referencedColumns: ["match_id","member_id"]
    },{
      foreignKeyName: "goals_match_id_scorer_id_fkey"
      columns: ["match_id","scorer_id"]
isOneToOne: false
      referencedRelation: "roster_view"
      referencedColumns: ["match_id","member_id"]
    }
                  ]
                },"guest_claims": {
                  Row: {
                    "code": string,"created_at": string,"league_id": string,"member_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"league_id": string,"member_id": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"league_id"?: string,"member_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "guest_claims_league_id_fkey"
      columns: ["league_id"]
isOneToOne: false
      referencedRelation: "leagues"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "guest_claims_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "league_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "guest_claims_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "members_view"
      referencedColumns: ["id"]
    }
                  ]
                },"league_members": {
                  Row: {
                    "ended_at": string | null,"guest_name": string | null,"guest_role": Database["public"]['Enums']["player_role"] | null,"id": string,"joined_at": string,"league_id": string,"role": Database["public"]['Enums']["member_role"],"shirt_number": number | null,"status": Database["public"]['Enums']["member_status"],"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ended_at"?: string | null,"guest_name"?: string | null,"guest_role"?: Database["public"]['Enums']["player_role"] | null,"id"?: string,"joined_at"?: string,"league_id": string,"role"?: Database["public"]['Enums']["member_role"],"shirt_number"?: number | null,"status"?: Database["public"]['Enums']["member_status"],"user_id"?: string | null
                  }
                  Update: {
                    "ended_at"?: string | null,"guest_name"?: string | null,"guest_role"?: Database["public"]['Enums']["player_role"] | null,"id"?: string,"joined_at"?: string,"league_id"?: string,"role"?: Database["public"]['Enums']["member_role"],"shirt_number"?: number | null,"status"?: Database["public"]['Enums']["member_status"],"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "league_members_league_id_fkey"
      columns: ["league_id"]
isOneToOne: false
      referencedRelation: "leagues"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "league_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"leagues": {
                  Row: {
                    "app_link": string | null,"created_at": string,"id": string,"invite_code": string,"min_ballots": number,"name": string,"pay_link": string | null,"porcobaleno": boolean,"ranking_min_matches": number,"reveal_hour": number | null,"timezone": string,"vote_visibility": Database["public"]['Enums']["vote_visibility"],"voting_hours": number,"voting_min_hours": number
                  }
                  ComputedFields: never
                  Insert: {
                    "app_link"?: string | null,"created_at"?: string,"id"?: string,"invite_code": string,"min_ballots"?: number,"name": string,"pay_link"?: string | null,"porcobaleno"?: boolean,"ranking_min_matches"?: number,"reveal_hour"?: number | null,"timezone"?: string,"vote_visibility"?: Database["public"]['Enums']["vote_visibility"],"voting_hours"?: number,"voting_min_hours"?: number
                  }
                  Update: {
                    "app_link"?: string | null,"created_at"?: string,"id"?: string,"invite_code"?: string,"min_ballots"?: number,"name"?: string,"pay_link"?: string | null,"porcobaleno"?: boolean,"ranking_min_matches"?: number,"reveal_hour"?: number | null,"timezone"?: string,"vote_visibility"?: Database["public"]['Enums']["vote_visibility"],"voting_hours"?: number,"voting_min_hours"?: number
                  }
                  Relationships: [
                    
                  ]
                },"match_participants": {
                  Row: {
                    "brought_by": string | null,"extra_assists": number,"going_since": string | null,"league_id": string,"match_id": string,"member_id": string,"paid_at": string | null,"played": boolean,"played_role": Database["public"]['Enums']["player_role"] | null,"responded_at": string | null,"response": Database["public"]['Enums']["rsvp"] | null,"spot": number | null,"team": Database["public"]['Enums']["team_side"] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brought_by"?: string | null,"extra_assists"?: number,"going_since"?: string | null,"league_id": string,"match_id": string,"member_id": string,"paid_at"?: string | null,"played"?: boolean,"played_role"?: Database["public"]['Enums']["player_role"] | null,"responded_at"?: string | null,"response"?: Database["public"]['Enums']["rsvp"] | null,"spot"?: number | null,"team"?: Database["public"]['Enums']["team_side"] | null
                  }
                  Update: {
                    "brought_by"?: string | null,"extra_assists"?: number,"going_since"?: string | null,"league_id"?: string,"match_id"?: string,"member_id"?: string,"paid_at"?: string | null,"played"?: boolean,"played_role"?: Database["public"]['Enums']["player_role"] | null,"responded_at"?: string | null,"response"?: Database["public"]['Enums']["rsvp"] | null,"spot"?: number | null,"team"?: Database["public"]['Enums']["team_side"] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_participants_brought_by_fkey"
      columns: ["brought_by"]
isOneToOne: false
      referencedRelation: "league_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_participants_brought_by_fkey"
      columns: ["brought_by"]
isOneToOne: false
      referencedRelation: "members_view"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_participants_match_id_league_id_fkey"
      columns: ["match_id","league_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id","league_id"]
    },{
      foreignKeyName: "match_participants_member_id_league_id_fkey"
      columns: ["member_id","league_id"]
isOneToOne: false
      referencedRelation: "league_members"
      referencedColumns: ["id","league_id"]
    },{
      foreignKeyName: "match_participants_member_id_league_id_fkey"
      columns: ["member_id","league_id"]
isOneToOne: false
      referencedRelation: "members_view"
      referencedColumns: ["id","league_id"]
    }
                  ]
                },"match_ratings": {
                  Row: {
                    "is_mvp": boolean,"match_id": string,"member_id": string,"overall_after": number | null,"overall_before": number | null,"rank": number | null,"rating": number | null,"season_overall_after": number | null,"votes_count": number,"xp": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "is_mvp"?: boolean,"match_id": string,"member_id": string,"overall_after"?: number | null,"overall_before"?: number | null,"rank"?: number | null,"rating"?: number | null,"season_overall_after"?: number | null,"votes_count"?: number,"xp"?: Json | null
                  }
                  Update: {
                    "is_mvp"?: boolean,"match_id"?: string,"member_id"?: string,"overall_after"?: number | null,"overall_before"?: number | null,"rank"?: number | null,"rating"?: number | null,"season_overall_after"?: number | null,"votes_count"?: number,"xp"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_ratings_match_id_member_id_fkey"
      columns: ["match_id","member_id"]
isOneToOne: true
      referencedRelation: "match_participants"
      referencedColumns: ["match_id","member_id"]
    },{
      foreignKeyName: "match_ratings_match_id_member_id_fkey"
      columns: ["match_id","member_id"]
isOneToOne: true
      referencedRelation: "roster_view"
      referencedColumns: ["match_id","member_id"]
    }
                  ]
                },"match_series": {
                  Row: {
                    "active": boolean,"address": string | null,"created_at": string,"duration_min": number,"fee_cents": number | null,"first_date": string,"id": string,"internal": boolean,"interval_weeks": number,"league_id": string,"local_time": string,"max_players": number,"notes": string | null,"venue": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"address"?: string | null,"created_at"?: string,"duration_min": number,"fee_cents"?: number | null,"first_date": string,"id"?: string,"internal"?: boolean,"interval_weeks": number,"league_id": string,"local_time": string,"max_players": number,"notes"?: string | null,"venue": string
                  }
                  Update: {
                    "active"?: boolean,"address"?: string | null,"created_at"?: string,"duration_min"?: number,"fee_cents"?: number | null,"first_date"?: string,"id"?: string,"internal"?: boolean,"interval_weeks"?: number,"league_id"?: string,"local_time"?: string,"max_players"?: number,"notes"?: string | null,"venue"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_series_league_id_fkey"
      columns: ["league_id"]
isOneToOne: false
      referencedRelation: "leagues"
      referencedColumns: ["id"]
    }
                  ]
                },"matches": {
                  Row: {
                    "address": string | null,"called_at": string | null,"cancel_reason": string | null,"created_at": string,"created_by": string | null,"date_options": (string)[] | null,"duration_min": number,"fee_cents": number | null,"formation": string | null,"formation_b": string | null,"id": string,"internal": boolean,"last_request_id": string | null,"league_id": string,"max_players": number,"notes": string | null,"occurrence_date": string | null,"score_a": number | null,"score_b": number | null,"season_id": string,"series_id": string | null,"starts_at": string,"status": Database["public"]['Enums']["match_status"],"status_before_cancel": Database["public"]['Enums']["match_status"] | null,"team_a_name": string,"team_b_name": string,"updated_at": string,"venue": string,"version": number,"vote_visibility": Database["public"]['Enums']["vote_visibility"],"voting_closed_at": string | null,"voting_closes_at": string | null,"voting_opened_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"called_at"?: string | null,"cancel_reason"?: string | null,"created_at"?: string,"created_by"?: string | null,"date_options"?: (string)[] | null,"duration_min"?: number,"fee_cents"?: number | null,"formation"?: string | null,"formation_b"?: string | null,"id"?: string,"internal"?: boolean,"last_request_id"?: string | null,"league_id": string,"max_players"?: number,"notes"?: string | null,"occurrence_date"?: string | null,"score_a"?: number | null,"score_b"?: number | null,"season_id": string,"series_id"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["match_status"],"status_before_cancel"?: Database["public"]['Enums']["match_status"] | null,"team_a_name"?: string,"team_b_name"?: string,"updated_at"?: string,"venue": string,"version"?: number,"vote_visibility"?: Database["public"]['Enums']["vote_visibility"],"voting_closed_at"?: string | null,"voting_closes_at"?: string | null,"voting_opened_at"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"called_at"?: string | null,"cancel_reason"?: string | null,"created_at"?: string,"created_by"?: string | null,"date_options"?: (string)[] | null,"duration_min"?: number,"fee_cents"?: number | null,"formation"?: string | null,"formation_b"?: string | null,"id"?: string,"internal"?: boolean,"last_request_id"?: string | null,"league_id"?: string,"max_players"?: number,"notes"?: string | null,"occurrence_date"?: string | null,"score_a"?: number | null,"score_b"?: number | null,"season_id"?: string,"series_id"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["match_status"],"status_before_cancel"?: Database["public"]['Enums']["match_status"] | null,"team_a_name"?: string,"team_b_name"?: string,"updated_at"?: string,"venue"?: string,"version"?: number,"vote_visibility"?: Database["public"]['Enums']["vote_visibility"],"voting_closed_at"?: string | null,"voting_closes_at"?: string | null,"voting_opened_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "matches_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "league_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "members_view"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_league_id_fkey"
      columns: ["league_id"]
isOneToOne: false
      referencedRelation: "leagues"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_season_id_league_id_fkey"
      columns: ["season_id","league_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id","league_id"]
    },{
      foreignKeyName: "matches_series_id_fkey"
      columns: ["series_id"]
isOneToOne: false
      referencedRelation: "match_series"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_prefs": {
                  Row: {
                    "match_changes": boolean,"match_new": boolean,"reminders": boolean,"results": boolean,"user_id": string,"voting": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "match_changes"?: boolean,"match_new"?: boolean,"reminders"?: boolean,"results"?: boolean,"user_id": string,"voting"?: boolean
                  }
                  Update: {
                    "match_changes"?: boolean,"match_new"?: boolean,"reminders"?: boolean,"results"?: boolean,"user_id"?: string,"voting"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_prefs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"created_at": string,"dedupe_key": string | null,"id": string,"kind": Database["public"]['Enums']["notification_kind"],"league_id": string | null,"match_id": string | null,"push_attempts": number,"push_state": string,"read_at": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"dedupe_key"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["notification_kind"],"league_id"?: string | null,"match_id"?: string | null,"push_attempts"?: number,"push_state"?: string,"read_at"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"dedupe_key"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["notification_kind"],"league_id"?: string | null,"match_id"?: string | null,"push_attempts"?: number,"push_state"?: string,"read_at"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_league_id_fkey"
      columns: ["league_id"]
isOneToOne: false
      referencedRelation: "leagues"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"bio": string | null,"birth_date": string | null,"card_style": string,"created_at": string,"foot": string | null,"full_name": string,"id": string,"jersey_number": number | null,"nickname": string | null,"onboarded_at": string | null,"primary_role": Database["public"]['Enums']["player_role"] | null,"secondary_role": Database["public"]['Enums']["player_role"] | null,"tag": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"bio"?: string | null,"birth_date"?: string | null,"card_style"?: string,"created_at"?: string,"foot"?: string | null,"full_name"?: string,"id": string,"jersey_number"?: number | null,"nickname"?: string | null,"onboarded_at"?: string | null,"primary_role"?: Database["public"]['Enums']["player_role"] | null,"secondary_role"?: Database["public"]['Enums']["player_role"] | null,"tag"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"bio"?: string | null,"birth_date"?: string | null,"card_style"?: string,"created_at"?: string,"foot"?: string | null,"full_name"?: string,"id"?: string,"jersey_number"?: number | null,"nickname"?: string | null,"onboarded_at"?: string | null,"primary_role"?: Database["public"]['Enums']["player_role"] | null,"secondary_role"?: Database["public"]['Enums']["player_role"] | null,"tag"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_tokens": {
                  Row: {
                    "platform": string,"token": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "platform": string,"token": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "platform"?: string,"token"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_tokens_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"season_awards": {
                  Row: {
                    "kind": Database["public"]['Enums']["award_kind"],"member_id": string,"season_id": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "kind": Database["public"]['Enums']["award_kind"],"member_id": string,"season_id": string,"value": number
                  }
                  Update: {
                    "kind"?: Database["public"]['Enums']["award_kind"],"member_id"?: string,"season_id"?: string,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "season_awards_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "league_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "season_awards_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members_view"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "season_awards_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"seasons": {
                  Row: {
                    "ended_at": string | null,"id": string,"league_id": string,"name": string,"started_at": string,"status": Database["public"]['Enums']["season_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "ended_at"?: string | null,"id"?: string,"league_id": string,"name": string,"started_at"?: string,"status"?: Database["public"]['Enums']["season_status"]
                  }
                  Update: {
                    "ended_at"?: string | null,"id"?: string,"league_id"?: string,"name"?: string,"started_at"?: string,"status"?: Database["public"]['Enums']["season_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "seasons_league_id_fkey"
      columns: ["league_id"]
isOneToOne: false
      referencedRelation: "leagues"
      referencedColumns: ["id"]
    }
                  ]
                },"votes": {
                  Row: {
                    "match_id": string,"score": number,"target_id": string,"voter_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "match_id": string,"score": number,"target_id": string,"voter_id": string
                  }
                  Update: {
                    "match_id"?: string,"score"?: number,"target_id"?: string,"voter_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "votes_match_id_target_id_fkey"
      columns: ["match_id","target_id"]
isOneToOne: false
      referencedRelation: "match_participants"
      referencedColumns: ["match_id","member_id"]
    },{
      foreignKeyName: "votes_match_id_target_id_fkey"
      columns: ["match_id","target_id"]
isOneToOne: false
      referencedRelation: "roster_view"
      referencedColumns: ["match_id","member_id"]
    },{
      foreignKeyName: "votes_match_id_voter_id_fkey"
      columns: ["match_id","voter_id"]
isOneToOne: false
      referencedRelation: "ballots"
      referencedColumns: ["match_id","voter_id"]
    }
                  ]
                }
          }
          Views: {
            "members_view": {
                  Row: {
                    "avatar_path": string | null,"bio": string | null,"birth_date": string | null,"card_style": string,"foot": string | null,"full_name": string | null,"has_played": boolean | null,"id": string,"is_guest": boolean | null,"jersey_number": number | null,"joined_at": string,"league_id": string,"name": string,"primary_role": Database["public"]['Enums']["player_role"],"role": Database["public"]['Enums']["member_role"],"secondary_role": Database["public"]['Enums']["player_role"] | null,"shirt_number": number | null,"status": Database["public"]['Enums']["member_status"],"tag": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "league_members_league_id_fkey"
      columns: ["league_id"]
isOneToOne: false
      referencedRelation: "leagues"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "league_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"roster_view": {
                  Row: {
                    "brought_by": string | null,"extra_assists": number,"in_squad": boolean,"league_id": string,"match_id": string,"member_id": string,"paid_at": string | null,"played": boolean,"played_role": Database["public"]['Enums']["player_role"] | null,"responded_at": string | null,"response": Database["public"]['Enums']["rsvp"] | null,"slot": number | null,"spot": number | null,"team": Database["public"]['Enums']["team_side"] | null,"waitlisted": boolean
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "match_participants_brought_by_fkey"
      columns: ["brought_by"]
isOneToOne: false
      referencedRelation: "league_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_participants_brought_by_fkey"
      columns: ["brought_by"]
isOneToOne: false
      referencedRelation: "members_view"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_participants_match_id_league_id_fkey"
      columns: ["match_id","league_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id","league_id"]
    },{
      foreignKeyName: "match_participants_member_id_league_id_fkey"
      columns: ["member_id","league_id"]
isOneToOne: false
      referencedRelation: "league_members"
      referencedColumns: ["id","league_id"]
    },{
      foreignKeyName: "match_participants_member_id_league_id_fkey"
      columns: ["member_id","league_id"]
isOneToOne: false
      referencedRelation: "members_view"
      referencedColumns: ["id","league_id"]
    }
                  ]
                }
          }
          Functions: {
            "bring_friend":
{ Args: { "p_match": string,"p_name": string }; Returns: string
                           },
"call_substitutes":
{ Args: { "p_match": string }; Returns: number
                           },
"cancel_match":
{ Args: { "p_match": string,"p_reason": string,"p_stop_series"?: boolean }; Returns: undefined
                           },
"choose_date":
{ Args: { "p_match": string,"p_starts_at": string }; Returns: undefined
                           },
"close_season":
{ Args: { "p_new_name": string,"p_season": string }; Returns: string
                           },
"close_voting":
{ Args: { "p_match": string }; Returns: undefined
                           },
"create_guest_claim":
{ Args: { "p_member": string }; Returns: string
                           },
"create_league":
{ Args: { "p_name": string,"p_season_name": string }; Returns: string
                           },
"create_match":
{ Args: { "p_address": string,"p_date_options"?: (string)[],"p_duration": number,"p_fee_cents"?: number,"p_id": string,"p_internal"?: boolean,"p_league": string,"p_max_players": number,"p_notes": string,"p_opponent"?: string,"p_repeat_weeks"?: number,"p_starts_at": string,"p_venue": string }; Returns: string
                           },
"delete_guest":
{ Args: { "p_member": string }; Returns: undefined
                           },
"delete_league":
{ Args: { "p_confirm_name": string,"p_league": string }; Returns: undefined
                           },
"delete_match":
{ Args: { "p_match": string,"p_stop_series"?: boolean }; Returns: undefined
                           },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"get_debts":
{ Args: { "p_league": string }; Returns: {
              "cents": number,"matches": number,"member_id": string
            }[]
                           },
"get_league_games":
{ Args: { "p_league": string }; Returns: Json
                           },
"get_league_stats":
{ Args: { "p_league": string,"p_season"?: string }; Returns: {
              "assists": number,"avg_rating": number,"clean_sheets": number,"conceded": number,"draws": number,"form": Json,"form_avg": number,"goals": number,"last_rating": number,"losses": number,"member_id": string,"mvps": number,"overall": number,"overall_delta": number,"own_goals": number,"played": number,"rated": number,"rating_stddev": number,"roles": Json,"wins": number
            }[]
                           },
"get_match_votes":
{ Args: { "p_match": string }; Returns: {
              "score": number,"target_id": string,"voter_id": string
            }[]
                           },
"get_member_history":
{ Args: { "p_member": string }; Returns: {
              "assists": number,"goals": number,"is_mvp": boolean,"match_id": string,"overall_after": number,"overall_before": number,"played_role": Database["public"]['Enums']["player_role"],"rank": number,"rating": number,"score_a": number,"score_b": number,"season_id": string,"starts_at": string,"status": Database["public"]['Enums']["match_status"],"team": Database["public"]['Enums']["team_side"],"team_a_name": string,"team_b_name": string,"venue": string,"votes_count": number,"xp": Json
            }[]
                           },
"get_my_ballot":
{ Args: { "p_match": string }; Returns: {
              "score": number,"target_id": string
            }[]
                           },
"get_partnerships":
{ Args: { "p_league": string,"p_season"?: string }; Returns: {
              "a": string,"a_to_b": number,"b": string,"b_to_a": number,"played": number,"wins": number
            }[]
                           },
"get_records":
{ Args: { "p_league": string }; Returns: {
              "kind": string,"match_id": string,"member_id": string,"value": number
            }[]
                           },
"get_reliability":
{ Args: { "p_member": string }; Returns: {
              "confirmed": number,"late": number,"missed": number
            }[]
                           },
"get_season_awards":
{ Args: { "p_season": string }; Returns: {
              "kind": Database["public"]['Enums']["award_kind"],"member_id": string,"value": number
            }[]
                           },
"get_team_record":
{ Args: { "p_league": string,"p_season"?: string }; Returns: {
              "draws": number,"goals_against": number,"goals_for": number,"losses": number,"played": number,"wins": number
            }[]
                           },
"get_voting_status":
{ Args: { "p_match": string }; Returns: {
              "can_vote": boolean,"done": boolean,"i_must_vote": boolean,"member_id": string,"skipped": boolean
            }[]
                           },
"join_league":
{ Args: { "p_code": string }; Returns: string
                           },
"leave_league":
{ Args: { "p_league": string }; Returns: undefined
                           },
"merge_guest":
{ Args: { "p_guest": string,"p_member": string }; Returns: undefined
                           },
"my_open_ballots":
{ Args: Record<PropertyKey, never>; Returns: {
              "closes_at": string,"league_id": string,"match_id": string,"missing": number
            }[]
                           },
"ping":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"preview_invite":
{ Args: { "p_code": string }; Returns: {
              "already_member": boolean,"guest_name": string,"league_name": string,"members": number
            }[]
                           },
"regenerate_invite_code":
{ Args: { "p_league": string }; Returns: string
                           },
"register_push_token":
{ Args: { "p_platform": string,"p_token": string }; Returns: undefined
                           },
"remove_friend":
{ Args: { "p_match": string,"p_member": string }; Returns: undefined
                           },
"rename_season":
{ Args: { "p_name": string,"p_season": string }; Returns: undefined
                           },
"reopen_voting":
{ Args: { "p_hours": number,"p_match": string }; Returns: undefined
                           },
"report_error":
{ Args: { "p_app"?: string,"p_message": string,"p_stack"?: string }; Returns: undefined
                           },
"respond_to_match":
{ Args: { "p_match": string,"p_member"?: string,"p_response": Database["public"]['Enums']["rsvp"] }; Returns: undefined
                           },
"restore_match":
{ Args: { "p_match": string }; Returns: undefined
                           },
"save_guest":
{ Args: { "p_league": string,"p_member": string,"p_name": string,"p_role": Database["public"]['Enums']["player_role"] }; Returns: string
                           },
"save_result":
{ Args: { "p_formation"?: string,"p_formation_b"?: string,"p_goals": Json,"p_lineup": Json,"p_match": string,"p_request": string,"p_score_a": number,"p_score_b": number,"p_version": number }; Returns: undefined
                           },
"save_teams":
{ Args: { "p_formation"?: string,"p_formation_b"?: string,"p_match": string,"p_name_a": string,"p_name_b": string,"p_notify"?: boolean,"p_roles"?: Json,"p_spots"?: Json,"p_team_a": (string)[],"p_team_b": (string)[],"p_version": number }; Returns: undefined
                           },
"set_date_poll":
{ Args: { "p_match": string,"p_options": (string)[] }; Returns: undefined
                           },
"set_match_fee":
{ Args: { "p_fee_cents": number,"p_match": string }; Returns: undefined
                           },
"set_member_active":
{ Args: { "p_active": boolean,"p_member": string }; Returns: undefined
                           },
"set_member_role":
{ Args: { "p_member": string,"p_role": Database["public"]['Enums']["member_role"] }; Returns: undefined
                           },
"set_paid":
{ Args: { "p_match": string,"p_members": (string)[],"p_paid": boolean }; Returns: undefined
                           },
"set_shirt_number":
{ Args: { "p_member": string,"p_number": number }; Returns: undefined
                           },
"settle_debts":
{ Args: { "p_member": string }; Returns: undefined
                           },
"skip_vote":
{ Args: { "p_match": string,"p_skip"?: boolean }; Returns: undefined
                           },
"submit_ballot":
{ Args: { "p_match": string,"p_replace"?: boolean,"p_request": string,"p_visibility"?: Database["public"]['Enums']["vote_visibility"],"p_votes": Json }; Returns: undefined
                           },
"unregister_push_token":
{ Args: { "p_token": string }; Returns: undefined
                           },
"update_match":
{ Args: { "p_address": string,"p_duration": number,"p_fee_cents"?: number,"p_internal"?: boolean,"p_match": string,"p_max_players": number,"p_notes": string,"p_opponent"?: string,"p_starts_at": string,"p_venue": string,"p_version": number,"p_whole_series"?: boolean }; Returns: undefined
                           },
"void_ballot":
{ Args: { "p_match": string,"p_reason": string,"p_voter": string }; Returns: undefined
                           },
"vote_date":
{ Args: { "p_match": string,"p_picks": (string)[] }; Returns: undefined
                           }
          }
          Enums: {
            "award_kind": "best_player"|"top_scorer"|"top_assist"|"most_mvp"|"most_present"|"most_consistent"|"best_keeper","match_status": "scheduled"|"voting"|"closed"|"cancelled","member_role": "admin"|"vice"|"organizer"|"member","member_status": "active"|"left"|"removed","notification_kind": "match_created"|"match_updated"|"match_cancelled"|"waitlist_promoted"|"player_dropped"|"teams_published"|"rsvp_reminder"|"match_reminder"|"voting_open"|"voting_reminder"|"results_published"|"season_closed"|"result_reminder"|"role_changed","player_role": "POR"|"DIF"|"CEN"|"ATT"|"JOL","rsvp": "going"|"maybe"|"out","season_status": "active"|"archived","team_side": "A"|"B","vote_visibility": "secret"|"admins"|"everyone"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "award_kind": ["best_player", "top_scorer", "top_assist", "most_mvp", "most_present", "most_consistent", "best_keeper"],"match_status": ["scheduled", "voting", "closed", "cancelled"],"member_role": ["admin", "vice", "organizer", "member"],"member_status": ["active", "left", "removed"],"notification_kind": ["match_created", "match_updated", "match_cancelled", "waitlist_promoted", "player_dropped", "teams_published", "rsvp_reminder", "match_reminder", "voting_open", "voting_reminder", "results_published", "season_closed", "result_reminder", "role_changed"],"player_role": ["POR", "DIF", "CEN", "ATT", "JOL"],"rsvp": ["going", "maybe", "out"],"season_status": ["active", "archived"],"team_side": ["A", "B"],"vote_visibility": ["secret", "admins", "everyone"]
          }
        }
} as const
