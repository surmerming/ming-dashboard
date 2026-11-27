from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None

def upgrade():
    op.create_table("file_roots", sa.Column("id", sa.String(36), primary_key=True), sa.Column("path", sa.String(512), nullable=False, unique=True), sa.Column("created_at", sa.DateTime(), nullable=False))
    op.create_table("files", sa.Column("id", sa.String(36), primary_key=True), sa.Column("root_id", sa.String(36), nullable=False), sa.Column("relative_path", sa.Text(), nullable=False), sa.Column("file_name", sa.String(500), nullable=False), sa.Column("extension", sa.String(30), nullable=False), sa.Column("size", sa.BigInteger(), nullable=False), sa.Column("modified_at", sa.DateTime(), nullable=False), sa.Column("content_hash", sa.String(128), nullable=False), sa.Column("index_status", sa.String(32), nullable=False), sa.Column("indexed_at", sa.DateTime()))
    op.create_table("settings", sa.Column("key", sa.String(120), primary_key=True), sa.Column("value_json", sa.Text(), nullable=False), sa.Column("updated_at", sa.DateTime(), nullable=False))
    op.create_table("task_runs", sa.Column("id", sa.String(36), primary_key=True), sa.Column("kind", sa.String(60), nullable=False), sa.Column("status", sa.String(32), nullable=False), sa.Column("error_code", sa.String(80)), sa.Column("created_at", sa.DateTime(), nullable=False), sa.Column("updated_at", sa.DateTime(), nullable=False))
    op.create_table("todos", sa.Column("id", sa.String(36), primary_key=True), sa.Column("title", sa.String(500), nullable=False), sa.Column("status", sa.String(32), nullable=False), sa.Column("priority", sa.Integer(), nullable=False, server_default="0"), sa.Column("due_at", sa.DateTime()), sa.Column("created_at", sa.DateTime(), nullable=False), sa.Column("updated_at", sa.DateTime(), nullable=False), sa.Column("deleted_at", sa.DateTime()))
    op.create_table("calendar_events", sa.Column("id", sa.String(36), primary_key=True), sa.Column("title", sa.String(500), nullable=False), sa.Column("start_at", sa.DateTime(), nullable=False), sa.Column("end_at", sa.DateTime(), nullable=False), sa.Column("all_day", sa.Boolean(), nullable=False, server_default=sa.false()), sa.Column("created_at", sa.DateTime(), nullable=False), sa.Column("updated_at", sa.DateTime(), nullable=False), sa.Column("deleted_at", sa.DateTime()))
    op.create_table("agent_tasks", sa.Column("id", sa.String(36), primary_key=True), sa.Column("prompt", sa.Text(), nullable=False), sa.Column("status", sa.String(32), nullable=False), sa.Column("model", sa.String(120), nullable=False), sa.Column("output", sa.Text()), sa.Column("error_message", sa.Text()), sa.Column("created_at", sa.DateTime(), nullable=False), sa.Column("updated_at", sa.DateTime(), nullable=False))

def downgrade():
    for table in ("agent_tasks", "files", "file_roots", "calendar_events", "todos", "task_runs", "settings"): op.drop_table(table)
