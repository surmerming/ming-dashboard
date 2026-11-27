from alembic import op
import sqlalchemy as sa

revision = "0002_calendar_event_details"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("calendar_events", sa.Column("location", sa.String(500), nullable=False, server_default=""))
    op.add_column("calendar_events", sa.Column("note", sa.Text(), nullable=True))
    op.add_column("calendar_events", sa.Column("recurrence_rule", sa.String(32), nullable=False, server_default="不重复"))
    op.add_column("calendar_events", sa.Column("reminder", sa.String(64), nullable=False, server_default="开始前 15 分钟"))
    op.add_column("calendar_events", sa.Column("category", sa.String(32), nullable=False, server_default="work"))
    op.add_column("calendar_events", sa.Column("color", sa.String(16), nullable=False, server_default="blue"))


def downgrade():
    for column in ("color", "category", "reminder", "recurrence_rule", "note", "location"):
        op.drop_column("calendar_events", column)
