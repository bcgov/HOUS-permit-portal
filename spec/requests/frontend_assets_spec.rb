require "rails_helper"

RSpec.describe "Frontend assets", type: :request do
  it "returns 404 for a missing Vite module requested with the browser's wildcard Accept header" do
    get "/vite/assets/missing-module.js", headers: { "Accept" => "*/*" }

    expect(response).to have_http_status(:not_found)
  end
end
