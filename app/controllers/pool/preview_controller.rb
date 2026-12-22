module Pool
  class PreviewController < ApplicationController
    layout "pool"

    def index
      response.headers["Cache-Control"] = "private, no-store"
    end
  end
end
