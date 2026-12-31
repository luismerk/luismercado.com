Rails.application.routes.draw do
  apa_host = lambda { |request|
    request.host == ENV.fetch('APA_HOST', Rails.env.production? ? 'apa.luismercado.com' : 'apa.localhost')
  }
  pool_host = lambda { |request|
    (Rails.env.production? ? ENV['POOL_ENABLED'] == 'true' : ENV['POOL_PREVIEW_ENABLED'] == 'true') && request.host == ENV.fetch(
      'POOL_HOST', Rails.env.production? ? 'pool.luismercado.com' : 'pool.localhost'
    )
  }
  html_page = ->(request) { request.format.html? && !request.path.match?(%r{\A/(api|assets|vite(?:-dev|-test)?)(/|$)}) }

  get '/up', to: 'rails/health#show'

  constraints pool_host do
    get 'activate', to: 'pool/invitations#new', as: :pool_activate, constraints: pool_host
    post 'activate', to: 'pool/invitations#create', constraints: pool_host
    get 'admin/practice-invitations', to: 'pool/practice_invitations#index', as: :pool_practice_invitations,
                                      constraints: pool_host
    post 'admin/practice-invitations', to: 'pool/practice_invitations#create', constraints: pool_host
    get 'forgot-password', to: 'pool/password_resets#new'
    post 'forgot-password', to: 'pool/password_resets#request_reset'
    get 'reset-password', to: 'pool/password_resets#edit'
    post 'reset-password', to: 'pool/password_resets#update'
    get 'login', to: 'pool/sessions#new', as: :pool_login, constraints: pool_host
    post 'login', to: 'pool/sessions#create', constraints: pool_host
    delete 'logout', to: 'pool/sessions#destroy', as: :pool_logout, constraints: pool_host
    get '/', to: 'pool/preview#index', as: :pool_preview, constraints: pool_host
    get 'api/official-comparison', to: 'pool/practice_matches#official_comparison', constraints: pool_host
    get 'api/practice-matches', to: 'pool/practice_matches#index', constraints: pool_host
    post 'api/practice-matches', to: 'pool/practice_matches#create', constraints: pool_host
    patch 'api/practice-matches/:id', to: 'pool/practice_matches#update', constraints: pool_host
    patch 'api/practice-preference', to: 'pool/practice_matches#update_preference', constraints: pool_host
    get '*path', to: 'pool/preview#index', constraints: lambda { |request|
      pool_host.call(request) && html_page.call(request)
    }
  end

  constraints apa_host do
    scope module: :apa, as: :apa do
      get 'activate', to: 'invitations#new', as: :activate
      post 'activate', to: 'invitations#create'
      get 'admin/practice-invitations', to: 'practice_invitations#index', as: :practice_invitations
      post 'admin/practice-invitations', to: 'practice_invitations#create'
      get 'forgot-password', to: 'password_resets#new'
      post 'forgot-password', to: 'password_resets#request_reset'
      get 'reset-password', to: 'password_resets#edit'
      post 'reset-password', to: 'password_resets#update'
      get 'login', to: 'sessions#new', as: :login
      post 'login', to: 'sessions#create'
      delete 'logout', to: 'sessions#destroy', as: :logout
      get 'api/me', to: 'dashboard#me', as: :me
      patch 'api/practice-preference', to: 'practice_matches#update_preference'
      resources :practice_matches, path: 'api/practice-matches', only: %i[index create update]
      get 'api/teams/:team_id/matches/:match_id/plan', to: 'match_plans#show'
      put 'api/teams/:team_id/matches/:match_id/plan', to: 'match_plans#update'
      get 'api/prediction-dataset', to: 'prediction_datasets#show'
      get 'api/history-integrity', to: 'history_integrity#show'
      get 'api/history-teams', to: 'history_team_profiles#index'
      get 'api/history-teams/:team_id', to: 'history_team_profiles#show'
      get 'api/players', to: 'player_profiles#index'
      get 'api/players/:alias_id', to: 'player_profiles#show'
      get 'api/league-snapshot', to: 'league_snapshots#show'
      post 'api/diagnostics', to: 'diagnostics#create'
      post 'api/league-snapshot', to: 'league_snapshots#create'
      get 'api/team-history', to: 'team_history#index'
      post 'api/team-history', to: 'team_history#create'
      get 'api/teams', to: 'teams#index'
      post 'api/teams', to: 'teams#create'
      get 'api/teams/:team_id/lineups', to: 'lineups#index'
      get 'api/teams/:team_id/statistics', to: 'team_statistics#index'
      post 'api/teams/:team_id/statistics', to: 'team_statistics#create'
      post 'api/roster/preview', to: 'rosters#preview'
      post 'api/roster/import-preview', to: 'rosters#import_preview'
      post 'api/connected-teams', to: 'configured_connections#teams'
      post 'api/connected-teams/roster', to: 'configured_connections#roster'
      post 'api/temporary-connection', to: 'temporary_connections#create'
      post 'api/temporary-connection/roster', to: 'temporary_connections#roster'
      post 'api/temporary-connection/disconnect', to: 'temporary_connections#disconnect'
      root 'dashboard#index'
      get '*path', to: 'dashboard#index', constraints: ->(request) { apa_host.call(request) && html_page.call(request) }
    end
  end

  constraints ->(request) { !apa_host.call(request) && !pool_host.call(request) } do
    root 'pages#home'
    get '*path', to: 'pages#home', constraints: lambda { |request|
      !apa_host.call(request) && !pool_host.call(request) && html_page.call(request)
    }
  end
end
