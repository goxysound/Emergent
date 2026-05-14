#====================================================================================================
# START - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================

# THIS SECTION CONTAINS CRITICAL TESTING INSTRUCTIONS FOR BOTH AGENTS
# BOTH MAIN_AGENT AND TESTING_AGENT MUST PRESERVE THIS ENTIRE BLOCK

# Communication Protocol:
# If the `testing_agent` is available, main agent should delegate all testing tasks to it.
#
# You have access to a file called `test_result.md`. This file contains the complete testing state
# and history, and is the primary means of communication between main and the testing agent.
#
# Main and testing agents must follow this exact format to maintain testing data. 
# The testing data must be entered in yaml format Below is the data structure:
# 
## user_problem_statement: {problem_statement}
## backend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.py"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## frontend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.js"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## metadata:
##   created_by: "main_agent"
##   version: "1.0"
##   test_sequence: 0
##   run_ui: false
##
## test_plan:
##   current_focus:
##     - "Task name 1"
##     - "Task name 2"
##   stuck_tasks:
##     - "Task name with persistent issues"
##   test_all: false
##   test_priority: "high_first"  # or "sequential" or "stuck_first"
##
## agent_communication:
##     -agent: "main"  # or "testing" or "user"
##     -message: "Communication message between agents"

# Protocol Guidelines for Main agent
#
# 1. Update Test Result File Before Testing:
#    - Main agent must always update the `test_result.md` file before calling the testing agent
#    - Add implementation details to the status_history
#    - Set `needs_retesting` to true for tasks that need testing
#    - Update the `test_plan` section to guide testing priorities
#    - Add a message to `agent_communication` explaining what you've done
#
# 2. Incorporate User Feedback:
#    - When a user provides feedback that something is or isn't working, add this information to the relevant task's status_history
#    - Update the working status based on user feedback
#    - If a user reports an issue with a task that was marked as working, increment the stuck_count
#    - Whenever user reports issue in the app, if we have testing agent and task_result.md file so find the appropriate task for that and append in status_history of that task to contain the user concern and problem as well 
#
# 3. Track Stuck Tasks:
#    - Monitor which tasks have high stuck_count values or where you are fixing same issue again and again, analyze that when you read task_result.md
#    - For persistent issues, use websearch tool to find solutions
#    - Pay special attention to tasks in the stuck_tasks list
#    - When you fix an issue with a stuck task, don't reset the stuck_count until the testing agent confirms it's working
#
# 4. Provide Context to Testing Agent:
#    - When calling the testing agent, provide clear instructions about:
#      - Which tasks need testing (reference the test_plan)
#      - Any authentication details or configuration needed
#      - Specific test scenarios to focus on
#      - Any known issues or edge cases to verify
#
# 5. Call the testing agent with specific instructions referring to test_result.md
#
# IMPORTANT: Main agent must ALWAYS update test_result.md BEFORE calling the testing agent, as it relies on this file to understand what to test next.

#====================================================================================================
# END - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================



#====================================================================================================
# Testing Data - Main Agent and testing sub agent both should log testing data below this section
#====================================================================================================

user_problem_statement: |
  Build a mobile app for an FMCG sales team with role-based store actions:
  - Manager/Admin: create planograms AND questionnaires, and assign them to specific stores
  - Sales Rep: only checks planograms (with photo + questionnaire answers)
  Latest scope: Questionnaire builder, store-level assignment for planograms & questionnaires, role-gated UI.

backend:
  - task: "Questionnaires CRUD"
    implemented: true
    working: true
    file: "backend/routers/questionnaires.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "New router added. GET (any role), POST/PUT/DELETE require admin/manager. Validates at least one question."
        - working: true
          agent: "testing"
          comment: "All CRUD paths verified. GET /questionnaires works for admin/manager/rep (200). POST as admin & manager with valid payload returns 200 with id and per-question ids. POST as rep -> 403 (Insufficient permissions). POST as admin with empty questions -> 400 ('At least one question is required'). GET /questionnaires/{id} as rep -> 200. PUT rename as admin -> 200 and reflects new name. PUT as rep -> 403. DELETE as rep -> 403. DELETE as admin -> 200 ({ok:true})."

  - task: "Outlet questionnaire assignment endpoints"
    implemented: true
    working: true
    file: "backend/routers/outlets.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "PATCH /api/outlets/{id}/questionnaires (admin/manager) and GET /api/outlets/{id}/questionnaires (any role)."
        - working: true
          agent: "testing"
          comment: "PATCH /api/outlets/{id}/questionnaires as admin returns 200 ({ok:true}); as rep returns 403. GET /api/outlets/{id}/questionnaires as rep returns 200 with the full assigned Questionnaire objects (verified both ids are present). PATCH unknown outlet id -> 404 ('Outlet not found')."

  - task: "PlanogramCheck supports questionnaire answers"
    implemented: true
    working: true
    file: "backend/routers/planograms.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "POST /api/planogram-checks now accepts questionnaire_id and answers[]. Resolves questionnaire_name. Existing fields preserved."
        - working: true
          agent: "testing"
          comment: "POST /api/planogram-checks as rep with planogram_id + questionnaire_id + answers returns 200; response includes questionnaire_id, questionnaire_name (resolved from DB), and answers list. Invalid questionnaire_id -> 404 ('Questionnaire not found'). POST without questionnaire_id still returns 200 (backward compatible)."

  - task: "Role enforcement for planograms"
    implemented: true
    working: true
    file: "backend/routers/planograms.py"
    stuck_count: 0
    priority: "medium"
    needs_retesting: false
    status_history:
        - working: true
          agent: "main"
          comment: "POST/DELETE require admin/manager via require_roles. Pre-existing — verify still works after model changes."
        - working: true
          agent: "testing"
          comment: "Confirmed after PlanogramCheck model changes. GET /planograms works for rep (200). POST /planograms as rep -> 403; as admin -> 200. DELETE /planograms as rep -> 403; as admin -> 200."

frontend:
  - task: "Admin Questionnaires page (manager/admin only)"
    implemented: true
    working: "NA"
    file: "frontend/app/admin/questionnaires.tsx"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "New page with dynamic question builder (text/yes_no/number/scale), edit, delete, assign-to-stores. Reps redirected away."

  - task: "Outlets tab: role-gated assign in store details"
    implemented: true
    working: "NA"
    file: "frontend/app/(tabs)/outlets.tsx"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "Store Details modal now shows Assign Planograms / Assign Questionnaires buttons only for admin/manager."

  - task: "PlanogramModal renders dynamic questionnaire questions"
    implemented: true
    working: "NA"
    file: "frontend/src/PlanogramModal.tsx"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "Loads /outlets/{id}/questionnaires, lets rep pick one, renders text/yes_no/number/scale answers, validates required, posts answers with check."

metadata:
  created_by: "main_agent"
  version: "1.1"
  test_sequence: 8
  run_ui: false

test_plan:
  current_focus:
    - "Questionnaires CRUD"
    - "Outlet questionnaire assignment endpoints"
    - "PlanogramCheck supports questionnaire answers"
  stuck_tasks: []
  test_all: false
  test_priority: "high_first"

agent_communication:
    - agent: "main"
      message: |
        Added role-based store actions: Manager/Admin can create planograms + questionnaires and assign them to stores. Reps can only do planogram check (fill questionnaire, take photo).
        Backend additions:
          - /api/questionnaires (GET any, POST/PUT/DELETE admin+manager)
          - /api/outlets/{id}/questionnaires (GET any, PATCH admin+manager)
          - /api/planogram-checks now accepts questionnaire_id + answers[]
        Please test these new endpoints and verify role-based 403s.
        Use credentials from /app/memory/test_credentials.md (admin@fmcg.com / admin123 etc.).
    - agent: "testing"
      message: |
        Ran full backend suite via /app/backend_test.py against https://field-sales-hub-17.preview.emergentagent.com/api. Result: 29/29 PASSED.
        Coverage:
          - AUTH login for admin/manager/rep -> 200 with bearer tokens.
          - Questionnaires CRUD: GET list (all roles 200), POST admin (200, ids assigned to each question), POST manager (200), POST rep (403), POST admin empty questions (400), GET by id as rep (200), PUT admin rename (200), PUT rep (403), DELETE rep (403), DELETE admin (200).
          - Outlet questionnaire assignment: PATCH admin (200), PATCH rep (403), GET as rep returns assigned questionnaires (200), PATCH unknown outlet (404).
          - Planogram-checks with questionnaire: valid (200, response contains questionnaire_id/name/answers), invalid questionnaire_id (404), without questionnaire_id (200).
          - Existing Planogram CRUD post-model-change: GET (rep 200), POST (rep 403, admin 200), DELETE (rep 403, admin 200).
        No critical or minor issues found. All role guards, validation errors, and FK-lookups behave as expected.
